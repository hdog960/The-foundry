import test from 'node:test';
import assert from 'node:assert/strict';
import { protectedAssets } from '../packages/diagnostics/protection.mjs';
const hash='a'.repeat(40), snap={sha:'f'.repeat(40),files:new Map([['hero.png',{hash}]])};
test('existing lockedAssets contract distinguishes matches, changed bytes and absent assets',()=>{
 const entry={path:'hero.png',gitBlobSHA:hash};
 assert.equal(protectedAssets(snap,{lockedAssets:[entry]}).pass,true);
 const r=protectedAssets(snap,{lockedAssets:[{...entry,gitBlobSHA:'b'.repeat(40)},{...entry,path:'absent'}]});
 assert.deepEqual(r.results.map(r=>r.status),['changed','missing']);assert.equal(r.pass,false);
 for(const entries of [[],[entry,entry],[{...entry,path:'../escape'}],[{...entry,gitBlobSHA:'x'}]])assert.throws(()=>protectedAssets(snap,{lockedAssets:entries}));
});
