import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { snapshot } from '../packages/core/snapshot.mjs';
import { inspectContracts } from '../packages/diagnostics/contracts.mjs';
import { diagnoseTypes } from '../packages/diagnostics/types.mjs';
import { reduceReplay } from '../packages/diagnostics/reduction.mjs';

test('extended diagnostics detect deliberate faults with redacted credential values',()=>{
  const root=mkdtempSync(join(tmpdir(),'foundry-extended-'));
  try {
    const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe'});
    git('init','-q');
    mkdirSync(join(root,'.github','workflows'),{recursive:true});
    const ignoredSecret='AKIA'+'A'.repeat(16);
    for (const [file,data] of Object.entries({
      'index.html':'<main id="repeat"></main><div id="repeat"></div><script src="app.js"></script>',
      'app.js':"// TODO remove test debug\nexport const x=1; debugger; localStorage.setItem('shared','a');",
      'obsolete.js':"export const y=2; localStorage.setItem('shared','b');",
      'logo.css':"a { background: url('./absent-logo.png') }",
      'typed.ts':"const x: string = 2; export {x};",
      'key.js':"export const shape='"+ignoredSecret+"';",
      '.github/workflows/build.yml':'permissions: write-all\n'
    })) writeFileSync(join(root,file),data);
    git('add','.');git('-c','user.name=QA','-c','user.email=qa@localhost','commit','-qm','deliberate faults');
    const snap=snapshot(root), result=inspectContracts(snap);
    const rules=new Set(result.findings.map(f=>f.rule));
    for (const rule of ['duplicate-element-id','unresolved-placeholder','debugger-statement','resource-path',
      'multiple-save-writers','unreferenced-module','unsafe-configuration','credential-pattern']) assert.ok(rules.has(rule),rule);
    assert.ok(!JSON.stringify(result).includes(ignoredSecret));
    assert.ok(diagnoseTypes(snap,'typed.ts').findings.some(f=>f.code===2322 && f.confidence==='confirmed'));
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('replay reduction preserves exact failure signature and verifies the final run',async()=>{
  const witness=await reduceReplay(['show-menu','needed','move-camera'],async actions=>({
    expected:'works',actual:actions.includes('needed')?'original failure':'unrelated failure',pass:false,runtimeErrors:0
  }));
  assert.equal(witness.reproduced,true);
  assert.deepEqual(witness.retainedActions,['needed']);
  assert.equal(witness.removed,2);
  const noBaseline=await reduceReplay(['step'],async()=>({pass:true}));
  assert.equal(noBaseline.reproduced,false);
});

const chrome=process.env.FOUNDRY_TEST_CHROMIUM, foldfarer=process.env.FOUNDRY_TEST_FOLDFARER;
const cli=fileURLToPath(new URL('../bin/foundry.mjs',import.meta.url));
test('FoldFarer campaign earns bridge, letter, combat win and preserves the journal save',
  {skip:!(chrome&&foldfarer) && 'Set browser and FoldFarer pilot paths.'},()=>{
    const raw=execFileSync(process.execPath,[cli,'replay',foldfarer,'--scenario','foldfarer-first-fold','--browser',chrome],
      {encoding:'utf8',timeout:55000});
    const report=JSON.parse(raw);
    assert.equal(report.pass,true);
    assert.equal(report.actions.filter(step=>step.action==='morrow-ink-needle').length,5);
    assert.equal(report.actions.at(-1).detail.won,true);
  });

test('the same FoldFarer campaign passes in a Playwright WebKit touch context',
  {skip:!(process.env.FOUNDRY_TEST_WEBKIT==='1'&&foldfarer) && 'Enable the pinned WebKit and FoldFarer pilot.'},()=>{
    const raw=execFileSync(process.execPath,[cli,'replay',foldfarer,'--scenario','foldfarer-first-fold','--engine','webkit'],
      {encoding:'utf8',timeout:55000});
    const report=JSON.parse(raw);
    assert.equal(report.browser.engine,'webkit');
    assert.equal(report.pass,true);
    assert.equal(report.actions.at(-1).detail.won,true);
  });
