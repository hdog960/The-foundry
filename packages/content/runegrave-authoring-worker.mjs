import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const game = file=>import(pathToFileURL(resolve('dist/js',file)).href);
const {FIRST_SOUL_ROOMS,createFirstSoulRoute,encounterPlan} = await game('run/firstSoul.js');
const {HostileEncounter} = await game('enemies/encounters.js');
const {makeRootvaultWorld,safeSpawn,isPositionFree} = await game('physics/world.js');
const {MortalHearts} = await game('health/mortalHearts.js');
const changes = JSON.parse(readFileSync('authored.json','utf8'));
const routeCoverage = new Map(), routeHash = createHash('sha256');
const replayedSeeds = 128;
for (let i=0;i<replayedSeeds;i++) {
  const seed = 'foundry-room-authoring-'+i;
  const ids = createFirstSoulRoute(seed).map(room=>room.id);
  assert.equal(new Set(ids).size,8,seed);
  assert.deepEqual(ids,createFirstSoulRoute(seed).map(room=>room.id),seed);
  routeHash.update(JSON.stringify([seed,ids]));
  for (const id of ids) routeCoverage.set(id,(routeCoverage.get(id) ?? 0)+1);
}
assert.equal(routeCoverage.size,FIRST_SOUL_ROOMS.length);
const rooms = changes.map(change=>{
  const room = FIRST_SOUL_ROOMS.find(room=>'room:'+room.id === change.id);
  assert.ok(room && routeCoverage.has(room.id),change.id);
  assert.deepEqual(room.waves,change.data.waves);
  const cameraHeights = [148,160,190,218,260,310];
  for (const height of cameraHeights) {
    const world = makeRootvaultWorld(420,height);
    const hero = safeSpawn(world,{x:110,y:105});
    const encounter = new HostileEncounter(world,'crypt',hero,encounterPlan(room));
    const health = new MortalHearts();
    for (const [index,wave] of room.waves.entries()) {
      const enemies = encounter.snapshot.enemies.filter(enemy=>enemy.alive);
      assert.equal(encounter.snapshot.wave,index+1,change.id);
      assert.deepEqual(enemies.map(enemy=>enemy.kind),wave,change.id);
      for (const enemy of enemies) {
        assert.ok(isPositionFree(world,enemy,enemy.radius),enemy.id);
        assert.equal(encounter.hitAt(enemy,0,enemy.hp,{x:1,y:0}),enemy.id);
      }
      encounter.step(1/120,hero,health);
    }
    assert.equal(encounter.snapshot.phase,'gate',change.id);
    const path = encounter.pathToExit(hero);
    assert.ok(path.length > 1 && path.every(point=>isPositionFree(world,point)),change.id);
  }
  return {id:change.id,wavesPassed:room.waves.length,enemySpawns:room.waves.flat().length*cameraHeights.length,
    cameraCases:cameraHeights.length,routeAppearances:routeCoverage.get(room.id)};
});
console.log(JSON.stringify({replayedSeeds,distinctRoomConfigurations:routeCoverage.size,rooms,
  sha256:routeHash.update(JSON.stringify(changes)).update(JSON.stringify(rooms)).digest('hex')}));
