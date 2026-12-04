import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [prefix,rawRuns] = process.argv.slice(2);
const work = process.cwd();
const load = path => import(pathToFileURL(join(work,'js',path)).href);
const {FIRST_SOUL_ROOMS,FIRST_SOUL_RELICS,createFirstSoulRoute,encounterPlan,FirstSoulInventory} = await load('run/firstSoul.js');
const {ENEMY_KINDS,HostileEncounter} = await load('enemies/encounters.js');
const {MortalHearts} = await load('health/mortalHearts.js');
const {SoulboltCombat} = await load('combat/soulbolts.js');
const {makeRootvaultWorld,safeSpawn,moveCircle,WALK_SPEED} = await load('physics/world.js');
const {FIXED_DT} = await load('physics/fixedStep.js');
const catalog = JSON.parse(readFileSync(join(work,'catalog.json'),'utf8'));
const entries = new Map(catalog.entries.map(item=>[item.id,item]));
const runCount = Number(rawRuns), appeared = new Map(), waveSizes = new Map(), profiles = [];
const digest = createHash('sha256');
let problem = null;
for (const room of FIRST_SOUL_ROOMS) {
  const item = entries.get('room:'+room.id);
  if (!item || item.title !== room.title ||
      JSON.stringify(item.data) !== JSON.stringify({waves:room.waves,family:room.family,strength:room.strength})) {
    problem = {reason:'room-import-mismatch',id:room.id}; break;
  }
}
if (!problem) for (const relic of FIRST_SOUL_RELICS) {
  const item = entries.get('relic:'+relic.id);
  if (!item || item.title !== relic.name || item.description !== relic.description ||
      item.data.rune !== relic.rune || item.data.quality !== relic.quality) {
    problem = {reason:'relic-import-mismatch',id:relic.id}; break;
  }
  const inventory = new FirstSoulInventory();
  inventory.acquire(relic.id,new MortalHearts());
  profiles.push({id:relic.id,profile:inventory.profile()});
}
if (!problem && !ENEMY_KINDS.every(name=>entries.has('enemy:'+name))) problem = {reason:'enemy-import-mismatch'};
if (!problem) for (let index=0;index<runCount;index++) {
  const seed=prefix+'-'+index;
  const route=createFirstSoulRoute(seed), ids=route.map(room=>room.id);
  if (new Set(ids).size !== 8 || ids.length !== 8 ||
      ids.join(',') !== createFirstSoulRoute(seed).map(room=>room.id).join(',')) {
    problem = {reason:'route-diverged',seed,observed:ids}; break;
  }
  digest.update(JSON.stringify([seed,ids])+'\n');
  for (const room of route) {
    appeared.set(room.id,(appeared.get(room.id) ?? 0)+1);
    for (const wave of room.waves) waveSizes.set(wave.length,(waveSizes.get(wave.length) ?? 0)+1);
  }
}
function fight(room, labProfile, seedIndex) {
  const world = makeRootvaultWorld(420,260);
  let actor = safeSpawn(world,{x:world.width*.26,y:world.minY+24});
  const health = new MortalHearts();
  const inventory = new FirstSoulInventory();
  for (const relic of labProfile.relics) inventory.acquire(relic,health);
  const encounter = new HostileEncounter(world,room ? 'crypt' : 'warden',actor,room ? encounterPlan(room) : undefined);
  const bolts = new SoulboltCombat(world,actor,false);
  bolts.setProfile(inventory.profile());
  let ticks = 0, damageDealt = 0, damageTaken = 0, hits = 0, bossPhase = 0;
  bolts.setHostileHitHandler((point,radius,damage,direction)=>{
    const before = encounter.enemies.reduce((sum,enemy)=>sum+enemy.hp,0);
    const id = encounter.hitAt(point,radius,damage,direction);
    if (id) {
      damageDealt += before-encounter.enemies.reduce((sum,enemy)=>sum+enemy.hp,0);
      hits++;
    }
    return id;
  });
  while (ticks < 2400 && encounter.state === 'locked' && !health.dead) {
    const targets = encounter.enemies.filter(enemy=>enemy.alive && enemy.state !== 'hidden');
    const target = targets.sort((a,b)=>Math.hypot(a.x-actor.x,a.y-actor.y)-Math.hypot(b.x-actor.x,b.y-actor.y))[0];
    if (target) {
      const x = target.x-actor.x, y = target.y-actor.y, distance = Math.hypot(x,y);
      const dx = x/(distance || 1), dy = y/(distance || 1);
      const orbit = seedIndex % 2 ? -1 : 1;
      const toward = distance > 114 ? 1 : distance < 64 ? -.8 : 0;
      if (!labProfile.idle) {
        const strafe = .65*orbit;
        actor = moveCircle(world,actor,{x:WALK_SPEED*(dx*toward-dy*strafe),y:WALK_SPEED*(dy*toward+dx*strafe)},FIXED_DT);
      }
      bolts.update(FIXED_DT,actor,{x:target.x-actor.x,y:target.y-actor.y},!labProfile.idle);
    } else bolts.update(FIXED_DT,actor,{x:0,y:0},false);
    health.step(FIXED_DT);
    const before = health.units;
    encounter.step(FIXED_DT,actor,health);
    damageTaken += before-health.units;
    bossPhase = Math.max(bossPhase,encounter.snapshot.bossPhase);
    ticks++;
  }
  const result = encounter.state === 'gate' ? 'cleared' : health.dead ? 'fallen' : 'timeLimit';
  if (result === 'cleared') inventory.roomCleared(health);
  return {result,ticks,damageDealt,damageTaken,healed:health.healed,shots:bolts.shots,hits,kills:encounter.kills,
    wave:encounter.wave,enemyShots:encounter.shots,bossPhase,bossDefeated:encounter.bossDefeated};
}

function benchmark() {
  const testedSeeds = Math.min(runCount,16);
  const replay = createHash('sha256');
  const builds = [
    {id:'baseline',relics:[]},{id:'damage',relics:['wyrd-fang']},{id:'cadence',relics:['skald-drum']},
    {id:'reach',relics:['storm-feather','hugin-lens']},{id:'ward',relics:['shieldroot','eir-thread']},
    {id:'knockback',relics:['ash-anchor']}
  ];
  const rows = new Map();
  const results = builds.map(build=>{
    const stats = {cleared:0,fallen:0,timeLimit:0,ticks:0,damageDealt:0,damageTaken:0,healed:0,shots:0,hits:0,
      kills:0,enemyShots:0,bossPhaseTwo:0,bossDefeated:0};
    for (let index=0;index<testedSeeds;index++) {
      const seed = prefix+'-'+index;
      for (const room of [...createFirstSoulRoute(seed),null]) {
        const id = room?.id ?? 'rootbound-warden';
        const observation = fight(room,build,index);
        replay.update(JSON.stringify([seed,build.id,id,observation])+'\n');
        const counters = rows.get(id) ?? {trials:0,cleared:0,fallen:0,timeLimit:0};
        counters.trials++;
        counters[observation.result]++;
        rows.set(id,counters);
        stats[observation.result]++;
        for (const key of ['ticks','damageDealt','damageTaken','healed','shots','hits','kills','enemyShots'])
          stats[key] += observation[key];
        stats.bossPhaseTwo += Number(observation.bossPhase === 2);
        stats.bossDefeated += Number(observation.bossDefeated);
      }
    }
    return {...build,...stats};
  });
  const idleBoss = fight(null,{relics:[],idle:true},0);
  replay.update(JSON.stringify(['idle-hero','rootbound-warden',idleBoss])+'\n');
  return {scope:'fixed-step combat with scripted movement, aim and independently assigned relic loadouts',
    testedSeeds,encounters:testedSeeds*9*builds.length,ticksPerSecond:1/FIXED_DT,maxSecondsPerEncounter:20,
    profiles:results,rooms:Object.fromEntries([...rows].sort()),idleBoss,replaySha256:replay.digest('hex')};
}

console.log(JSON.stringify({formatVersion:2,revision:catalog.revision,seedPrefix:prefix,requestedRuns:runCount,pass:problem===null,problem,
  authoredRooms:FIRST_SOUL_ROOMS.length,authoredRelics:FIRST_SOUL_RELICS.length,enemyKinds:ENEMY_KINDS.length,
  distinctRoomsSeen:appeared.size,roomCounts:Object.fromEntries([...appeared].sort()),waveSizes:Object.fromEntries(waveSizes),
  singleRelicCombatProfiles:profiles,replaySha256:digest.digest('hex'),combat:problem ? null : benchmark()}));
