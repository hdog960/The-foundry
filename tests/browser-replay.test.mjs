import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { snapshot } from '../packages/core/snapshot.mjs';
import { runBrowserScenario } from '../packages/diagnostics/browser.mjs';

const executablePath = process.env.FOUNDRY_TEST_CHROMIUM;
const cli = fileURLToPath(new URL('../bin/foundry.mjs',import.meta.url));
const ownRoot = fileURLToPath(new URL('../',import.meta.url));
test('replay CLI rejects repositories and revisions outside the reviewed scenario',()=>{
  assert.throws(()=>execFileSync(process.execPath,[cli,'replay',ownRoot,'--scenario',
    'foldfarer-second-thumb-act','--browser','never-launched'],{stdio:'pipe'}),error=>
    error.status === 2 && JSON.parse(error.stderr).error.includes('two reviewed FoldFarer revisions'));
});

test('browser replay uses committed bytes, caps evidence and detects uncaught errors',
  {skip:!executablePath && 'Set FOUNDRY_TEST_CHROMIUM to a trusted Chromium executable.'},async()=>{
    const root = mkdtempSync(join(tmpdir(),'foundry-replay-'));
    try {
      const git = (...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe'});
      git('init','-q');
      writeFileSync(join(root,'index.html'),'<button>Fixture</button><script src="/fixture.js"></script>');
      writeFileSync(join(root,'fixture.js'),[
        "document.querySelector('button').addEventListener('click',event=>event.target.textContent='Pressed');",
        "for(let i=0;i<40;i++) console.warn('fixture message excluded from report');",
        "throw new Error('fixture message excluded from report');"
      ].join('\n'));
      git('add','.');
      git('-c','user.name=Foundry Tests','-c','user.email=tests@localhost','commit','-qm','browser fixture');
      writeFileSync(join(root,'index.html'),'<p>Uncommitted edit</p>');
      const scenario = {
        id:'local-fixture',repository:'fixture/local',files:['index.html','fixture.js'],viewport:{width:844,height:390},
        async replay({page,origin,record}) {
          await page.goto(origin+'/');
          assert.equal(await page.evaluate(()=>fetch('/unlisted').then(r=>r.status)),404);
          await page.locator('button').tap();
          const actual = await page.locator('button').textContent();
          record('tap');
          return {expected:'Pressed',actual};
        }
      };
      const result = await runBrowserScenario({snap:snapshot(root),scenario,executablePath});
      assert.equal(result.actual,'Pressed');
      assert.equal(result.pass,false);
      assert.equal(result.runtimeErrors,1);
      assert.equal(result.runtime.events.length,30);
      assert.ok(result.runtime.dropped >= 10);
      assert.ok(!JSON.stringify(result).includes('fixture message excluded from report'));
      assert.ok(result.requests.events.some(event=>event.status===404 && event.path==='[unlisted]'));
      assert.deepEqual(result.actions.map(step=>step.action),['tap']);
    } finally { rmSync(root,{recursive:true,force:true}); }
  });
