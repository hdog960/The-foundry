import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { isDeepStrictEqual } from 'node:util';

const [source,rawDays] = process.argv.slice(2);
const context = {window:{}};
runInNewContext(readFileSync(source,'utf8'),context,{filename:'life-seasons-v2536.js',timeout:2000});
const engine = context.window.HearthLifeSeasons;
const homes = {mabel:'h0',rosie:'h0',oliver:'h1',jun:'h1',bea:'h2',finn:'h2'};
const needs = Object.fromEntries(engine.IDS.map(id=>[id,{social:50}]));
let state = {day:1,coins:300,townBonds:{},lifeSeasons:engine.clean(null)};
const hooks = {
  getState:()=>state,getResidentHome:id=>homes[id],getNeeds:id=>needs[id],
  getHomeMembers:home=>Object.keys(homes).filter(id=>homes[id]===home),
  getDone:()=>[]
};
let life = engine.setup(hooks);
life.toggle();
const requestedDays = Number(rawDays);
const digest = createHash('sha256');
let saveCycles = 0, celebrations = 0, duplicateClaimsRejected = 0, problem = null, simulatedDays = 1;
for (let day=2;day<=requestedDays;day++) {
  state.day = day;
  simulatedDays = day;
  const before = Object.fromEntries(engine.IDS.map(id=>[id,life.data.profiles[id].years]));
  const reported = life.nextDay(day);
  const advanced = engine.IDS.filter(id=>life.data.profiles[id].years > before[id]);
  if (reported !== advanced.length) {
    problem = {reason:'milestone-count-without-age-progress',day,reported,advanced:advanced.length,
      cappedResidents:engine.IDS.filter(id=>life.data.profiles[id].years === 300)};
    break;
  }
  for (const id of advanced) {
    const home = homes[id], host = hooks.getHomeMembers(home).find(person=>person!==id);
    if (!life.begin(home,id,'meal') || !life.completed(home,host,'meal',true,day)) {
      problem = {reason:'expected-celebration-failed',day,id};break;
    }
    celebrations++;
    if (life.completed(home,host,'meal',true,day) !== false) {
      problem = {reason:'duplicate-celebration',day,id};break;
    }
    duplicateClaimsRejected++;
  }
  if (problem) break;
  digest.update(JSON.stringify([day,reported,state.townBonds])+'\n');
  if (day % 28 === 0) {
    const old = state;
    state = JSON.parse(JSON.stringify(state));
    state.lifeSeasons = engine.clean(state.lifeSeasons);
    life = engine.setup(hooks);
    const serialize = value=>JSON.parse(JSON.stringify(value));
    const beforeSave = serialize(old), afterSave = serialize(state);
    if (!isDeepStrictEqual(beforeSave,afterSave)) {
      const changedCollections = Object.keys(beforeSave.lifeSeasons).filter(key=>
        !isDeepStrictEqual(beforeSave.lifeSeasons[key],afterSave.lifeSeasons[key]));
      problem={reason:'save-state-drift',day,changedCollections};break;
    }
    saveCycles++;
  }
}
console.log(JSON.stringify({formatVersion:1,repository:'hdog960/Hearth-and-harbor',scope:'adult aging module with synthetic household activity',
  requestedDays,simulatedDays,pass:!problem,problem,celebrations,duplicateClaimsRejected,saveCycles,
  residents:Object.fromEntries(engine.IDS.map(id=>[id,{years:life.data.profiles[id].years,chapter:life.stageFor(id).name}])),
  endingCoins:state.coins,townBonds:state.townBonds,retainedHistory:life.data.history.length,replaySha256:digest.digest('hex')}));
