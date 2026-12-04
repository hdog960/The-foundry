import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const engine = readFileSync('v45-engine.js','utf8');
const campaign = readFileSync('v30-campaign-data.js','utf8');
const transport = readFileSync('v30-net.js','utf8');
const network = transport.replace("await import('https://esm.run/trystero@0.26.0')",'window.fixtureTransport');
if (network === transport) throw Error('Reviewed transport injection point missing.');

const wire = [], rooms = new Map(), checks = [];
const check = (name, pass)=>checks.push({name,pass:Boolean(pass)});
function element() {
  return {style:{},dataset:{},listeners:{},children:[],
    classList:{add(){},remove(){},contains(){return false;},toggle(){}},
    addEventListener(type,listener){this.listeners[type] = listener;},
    appendChild(child){this.children.push(child);},focus(){},setAttribute(){},removeAttribute(){},
    getBoundingClientRect(){return {width:100,height:100};},
    querySelector(){return null;},querySelectorAll(){return [];},
    getContext(){return {clearRect(){},drawImage(){}};},textContent:'',innerHTML:'',value:'',disabled:false};
}
async function boot(id, counterpart, seed) {
  const elements = new Map(), storage = new Map();
  const document = {
    getElementById(name) {
      if (!elements.has(name)) elements.set(name,element());
      return elements.get(name);
    },
    createElement:element,addEventListener(){},querySelectorAll(){return [];}
  };
  const window = {AetherArt:{get(){return '';},terrain(){return '';}},
    addEventListener(){},dispatchEvent(){},innerWidth:390,
    fixtureTransport:{joinRoom(_options,code){
      const room = {code,handlers:new Map(),leave(){},
        makeAction(channel){
          const action = {send(packet,{target}){
            if (target !== counterpart) throw Error('Unexpected packet recipient.');
            wire.push({from:id,to:target,room:code,channel,packet:structuredClone(packet)});
          }};
          room.handlers.set(channel,action);
          return action;
        }};
      rooms.set(id,room);
      return room;
    }}
  };
  const localStorage = {
    getItem(key){return storage.get(key) ?? null;},
    setItem(key,value){storage.set(key,String(value));},
    removeItem(key){storage.delete(key);}
  };
  const location = {pathname:'/index.html',search:'',origin:'http://localhost'};
  const math = Object.create(Math);
  math.random = ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const time = {now:()=>1_700_000_000_000};
  const crypto = {getRandomValues(bytes){return bytes.fill(0);}};
  const bootTransport = new Function('window','document','Event','Date','return '+network.slice(network.indexOf('(async()=>')));
  await bootTransport(window,document,Event,time);
  let activeCallbacks;
  const connect = window.AetherNet.connect;
  window.AetherNet.connect = (code,host,callbacks)=>{
    activeCallbacks = callbacks;
    return connect(code,host,callbacks);
  };
  new Function('window','document','localStorage','location',campaign)(window,document,localStorage,location);
  new Function('window','document','localStorage','location','navigator','confirm','URLSearchParams',
    'Math','Date','crypto','setTimeout','clearTimeout',engine)(
    window,document,localStorage,location,{},()=>true,URLSearchParams,math,time,crypto,()=>0,()=>{});
  return {game:window.AetherGame,callbacks:()=>activeCallbacks,get:name=>document.getElementById(name),
    click:name=>document.getElementById(name).listeners.click()};
}

const host = await boot('host','guest',1), guest = await boot('guest','host',2);
const digest = value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sameState = ()=>digest(guest.game.get()) === digest(host.game.get());
function deliver({to,from,room,channel,packet}) {
  const receiver = rooms.get(to);
  if (receiver?.code === room) receiver.handlers.get(channel)?.onMessage?.(packet,{peerId:from});
}
function drain() {
  for (let count=0;wire.length;count++) {
    if (count === 120) throw Error('Unbounded simulated packet exchange.');
    deliver(wire.shift());
  }
}
host.game.startOnline();
guest.game.startOnline();
host.click('make-room');
guest.get('roomid').value = host.get('roomid').value;
guest.click('join-room');
rooms.get('host').onPeerJoin('guest');
rooms.get('guest').onPeerJoin('host');
drain();
check('Two reviewed game engines synchronized their real duel',sameState() && host.game.get().phase === 'playing');
host.click('end');
const delayedHostState = wire.find(packet=>packet.channel === 'sync');
drain();
check('Host made first legal turn',sameState() && host.game.get().turn === 1);
guest.click('end');
const guestAction = wire.shift();
deliver(guestAction);
const lostAck = wire.splice(0).find(packet=>packet.channel === 'sync');
check('Dropped reply left guest behind while host applied move once',host.game.get().turn === 0 && guest.game.get().turn === 1);
const final = digest(host.game.get());
deliver(guestAction);
drain();
check('Duplicate after lost ACK did not mutate the authoritative game again',sameState() && digest(host.game.get()) === final);
deliver({...guestAction,packet:{...guestAction.packet,seq:guestAction.packet.seq+1}});
drain();
check('Competing packet for the same prior board revision did not apply twice',sameState() && digest(host.game.get()) === final);
deliver(delayedHostState);
check('Delayed and reordered state did not roll back the guest',sameState());
deliver({...lostAck,packet:{rev:99,s:{...lostAck.packet.s,version:99,turn:1}}});
check('Game version mismatch was rejected even at a higher revision',sameState());
deliver({...guestAction,packet:{...guestAction.packet,seq:999,rev:lostAck.packet.rev,cmd:'malformed'}});
check('Malformed request did not mutate host',digest(host.game.get()) === final);
rooms.get('host').onPeerLeave('guest');
rooms.get('guest').onPeerLeave('host');
check('Disconnection paused the actual duel without changing the turn',host.game.get().phase === 'waiting' && host.game.get().turn === 0);
rooms.get('host').onPeerJoin('guest');
rooms.get('guest').onPeerJoin('host');
drain();
check('Reconnection converged on the preserved authoritative board',sameState() && digest(host.game.get()) === final);
const staleRoom = rooms.get('host');
const obsolete = host.callbacks();
guest.game.startOnline();
host.game.startOnline();
const reset = digest(host.game.get());
staleRoom.handlers.get('act').onMessage(guestAction.packet,{peerId:'guest'});
obsolete.join('guest');
obsolete.loadout(guest.game.loadouts().currentDeck);
obsolete.intent(guestAction.packet);
check('An obsolete transport and callbacks could not mutate the new game',digest(host.game.get()) === reset && wire.length === 0);
console.log(JSON.stringify({finalRevision:lostAck.packet.rev,finalStateSha256:final,checks}));
