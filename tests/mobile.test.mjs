import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../packages/mobile/cli.mjs';
import { inspectLayout } from '../packages/mobile/layout.mjs';

const controls = ['button','a','input','select'];
const zero = {left:0,right:0,top:0,bottom:0};

test('mobile layout detects blocked, small, clipped, overlapping and unsafe controls',()=>{
  const box = (x,y,width,height) => ({x,y,width,height});
  const viewport = {width:150,height:80};
  const documentExtent = {width:150,height:82};
  const found = inspectLayout({viewport,documentExtent,controls:[
    {selector:controls[0],box:box(0,0,35,35),hit:false},
    {selector:controls[1],box:box(10,15,20,26),hit:true,labelClipped:true},
    {selector:controls[2],box:box(125,2,42,42),hit:true},
    {selector:controls[3],box:null},
  ]},{...zero,left:5});
  assert.deepEqual(new Set(found.map(item=>item.rule)),new Set([
    'blocked-control','safe-area-intersection','touch-target-size','clipped-label','viewport-intersection',
    'missing-control','controls-overlap','document-scroll',
  ]));
});

test('native staging validates the explicit game pin before touching output',async()=>{
  await assert.rejects(run(['prepare-foldfarer',fileURLToPath(new URL('../',import.meta.url)),
    '--output','unused','--app-id','com.example.notagame','--app-name','Fixture']),/reviewed FoldFarer commit/);
});

test('pinned native staging verifies bytes, rejects replacement, and detects corruption',
  {skip:!process.env.FOUNDRY_TEST_FOLDFARER && 'Set FOUNDRY_TEST_FOLDFARER to the pinned FoldFarer checkout.'},async()=>{
    const work = mkdtempSync(join(tmpdir(),'foundry-mobile-')), output = join(work,'shell');
    const args = ['prepare-foldfarer',process.env.FOUNDRY_TEST_FOLDFARER,
      '--output',output,'--app-id','com.example.foldfarerfixture','--app-name','FoldFarer Fixture'];
    try {
      const first=await run(args);
      assert.equal(first.assets.length,9);
      assert.equal((await run(['verify-shell',output])).pass,true);
      assert.deepEqual(JSON.parse(readFileSync(join(output,'capacitor.config.json'))),{
        appId:'com.example.foldfarerfixture',appName:'FoldFarer Fixture',webDir:'www'
      });
      await assert.rejects(run(args),/exist/i);
      const path = join(output,'www','game.js');
      writeFileSync(path,'corrupt');
      const check = await run(['verify-shell',output]);
      assert.equal(check.pass,false);
      assert.deepEqual(check.issues,[{rule:'packaged-web-file-mismatch',path:'game.js'}]);
    } finally { rmSync(work,{recursive:true,force:true}); }
  });

test('FoldFarer reloads through its real service worker offline and preserves progress',
  {skip:!(process.env.FOUNDRY_TEST_CHROMIUM && process.env.FOUNDRY_TEST_FOLDFARER) &&
    'Set FOUNDRY_TEST_CHROMIUM and FOUNDRY_TEST_FOLDFARER.'},async()=>{
    const report = await run(['offline-foldfarer',process.env.FOUNDRY_TEST_FOLDFARER,
      '--browser',process.env.FOUNDRY_TEST_CHROMIUM]);
    assert.equal(report.pass,true);
    assert.equal(report.cache.resources.length,6);
    assert.equal(report.receivedDuringOffline,0);
    assert.ok(report.progress.x > report.movement.initialX + 7);
    assert.equal(report.update.installationState,'redundant');
    assert.equal(report.update.assetFailures,1);
    assert.equal(report.update.oldWorkerSurvived,true);
    assert.equal(report.update.saveSurvivedInterruptedOfflineLaunch,true);
    assert.equal(report.update.staleCacheRemoved,true);
    assert.equal(report.update.saveSurvivedUpdatedOfflineLaunch,true);
  });
