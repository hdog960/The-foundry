import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [work,prefix,rawRuns] = process.argv.slice(2);
const load = path => import(pathToFileURL(join(work,'js',path)).href);
const {FIRST_SOUL_ROOMS,FIRST_SOUL_RELICS,createFirstSoulRoute,FirstSoulInventory} = await load('run/firstSoul.js');
const {ENEMY_KINDS} = await load('enemies/encounters.js');
const {MortalHearts} = await load('health/mortalHearts.js');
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
console.log(JSON.stringify({formatVersion:1,revision:catalog.revision,seedPrefix:prefix,requestedRuns:runCount,pass:problem===null,problem,
  authoredRooms:FIRST_SOUL_ROOMS.length,authoredRelics:FIRST_SOUL_RELICS.length,enemyKinds:ENEMY_KINDS.length,
  distinctRoomsSeen:appeared.size,roomCounts:Object.fromEntries([...appeared].sort()),waveSizes:Object.fromEntries(waveSizes),
  singleRelicCombatProfiles:profiles,replaySha256:digest.digest('hex')}));
