import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {snapshot,blobs,originSlug} from '../packages/core/snapshot.mjs';
import {loadAdapter} from '../packages/core/adapter.mjs';
import {audit,context} from '../packages/intelligence/index.mjs';
import {diagnose} from '../packages/diagnostics/static.mjs';
import {checkpoint,resume,cleanCheckout} from '../packages/command/handoff.mjs';
const root=mkdtempSync(join(tmpdir(),'foundry-test-')), repo=join(root,'game'), sidecar=join(root,'adapter.json');
const cli=fileURLToPath(new URL('../bin/foundry.mjs',import.meta.url));
function git(...args){return execFileSync('git',['-C',repo,...args],{windowsHide:true,encoding:'utf8'}).trim();}
function call(...args){return spawnSync(process.execPath,[cli,...args],{encoding:'utf8',windowsHide:true});}
const fake='ghp_'+'z'.repeat(35);
const base={schemaVersion:1,id:'demo',name:'Fixture',repository:'owner/example',source:['src'],assets:[],entrypoints:['index.html'],contentRegistries:[],saveFixtures:[],simulationHooks:[],authority:['README.md'],protectedSystems:['inventory namespace'],commands:{build:[],test:['npm test']},devices:[],performance:{},permissions:{discovery:'read-only',executeProjectCommands:false,commerce:'disabled'}};
const mission={owner:'Sol',assignment:['Diagnostics'],completed:[],remaining:[],tests:[],evidence:[],defects:[],blockers:[],next:['Review candidates'],verify:['npm test'],rollback:['Use previous checkout']};
let snap;
before(()=>{
  mkdirSync(join(repo,'src'),{recursive:true});
  git('init','-q','-b','foundation');
  git('config','core.autocrlf','false');git('remote','add','origin','https://github.com/owner/example.git');
  const data={'README.md':'fixture','index.html':'<!-- <img src="bogus"> -->\n<script src="src/a.js"></script><img src="gone.png">',
    'src/a.js':"import './b.js'; import './absent.js'; import 'missing-package';\nconst token = '"+fake+"';",
    'src/b.js':"import './a.js';",'src/bad.js':'const = ;','bad.json':'{"broken":}',
    'src/types.ts':"import type { A } from './engine.js'; export interface B {}",'src/engine.ts':"import './types.js'; export interface A {}",
    'package.json':JSON.stringify({scripts:{test:'do-not-execute'}})};
  for(const [p,s] of Object.entries(data))writeFileSync(join(repo,p),s);
  git('add','.');git('-c','user.name=Test','-c','user.email=test@localhost','commit','-qm','fixture');
  snap=snapshot(repo);writeFileSync(sidecar,JSON.stringify(base));
});
after(()=>rmSync(root,{recursive:true,force:true}));
test('indexed bytes and script names come only from the commit',()=>{
  writeFileSync(join(repo,'src/a.js'),'workspace edit');
  try {
    assert.match(blobs(snap,['src/a.js']).get('src/a.js'),/absent/);
    const report=audit(snap,loadAdapter(sidecar,snap));
    assert.equal(report.fileCount,9);assert.deepEqual(report.manifest.scripts,['test']);
    assert.ok(!JSON.stringify(report).includes('do-not-execute'));
    assert.ok(!cleanCheckout(snap));
  } finally {git('restore','src/a.js');}
});
test('adapter enforces paths, authority, identity, permission and version',()=>{
  for (const patch of [{source:['../x']},{assets:['C:/outside']},{entrypoints:['x']},{schemaVersion:2},{repository:'wrong/repo'},{permissions:{...base.permissions,executeProjectCommands:true}},{typo:1}]) {
    writeFileSync(sidecar,JSON.stringify({...base,...patch}));assert.throws(()=>loadAdapter(sidecar,snap));
  }
  writeFileSync(sidecar,JSON.stringify(base));
});
test('context is scoped, bounded and anchored to authority',()=>{
  const result=context(snap,'content',base,1);
  assert.equal(result.sha,snap.sha);assert.deepEqual(result.authority,['README.md']);assert.ok(result.files.length<=1);
  assert.throws(()=>context(snap,'constructor',base));
});
test('faults have stable codes, exact lines, confidence and redacted output',()=>{
  const result=diagnose(snap);
  const rules=result.findings.map(f=>f.rule).sort();
  assert.deepEqual(rules,['credential-pattern','import-cycle','invalid-json','missing-page-resource','syntax','undeclared-import','unresolved-import'].sort());
  assert.equal(result.findings.find(f=>f.rule==='credential-pattern').line,2);
  assert.ok(!JSON.stringify(result).includes(fake));
  assert.equal(diagnose(snap,'index.html').findings.length,1);
  assert.throws(()=>diagnose(snap,'unmatched'));
});
test('CLI emits structured failures and strict status for confirmed faults',()=>{
  assert.equal(call('debug',repo,'--scope','src/bad.js','--strict').status,1);
  assert.equal(call('debug',repo,'--scope','src/a.js','--strict').status,0);
  for (const args of [['launch',repo],['audit',repo,'--run'],['context',repo],['checkpoint',repo],['audit']]) {
    const r=call(...args);assert.equal(r.status,2);assert.ok(JSON.parse(r.stderr).error);
  }
});
test('handoff checks identity, exact revision, delegated owner, worktree and remote',async()=>{
  const record=checkpoint(snap,mission), same=async()=>snap.sha;
  assert.equal((await resume(snap,record,'Sol',same)).verified,true);
  await assert.rejects(resume(snap,record,'Other',same),/owner/);
  await assert.rejects(resume(snap,record,'Sol',async()=>'changed'),/moved/);
  for (const patch of [{repository:'different'},{branch:'new'},{sha:'old'}]) await assert.rejects(resume(snap,{...record,...patch},'Sol',same),/mismatch/);
  writeFileSync(join(repo,'untracked'),'x');
  try {await assert.rejects(resume(snap,record,'Sol',same),/clean/);} finally {rmSync(join(repo,'untracked'));}
  assert.throws(()=>checkpoint(snap,{...mission,next:[]}));
});
test('sensitive files and symlinks are excluded without opening target data',()=>{
  writeFileSync(join(repo,'.env'),'sensitive-value');
  git('add','-f','.env');git('update-index','--add','--cacheinfo','120000,'+snap.files.get('README.md').hash+',linked');git('-c','user.name=Test','-c','user.email=test@localhost','commit','-qm','private fixture');
  const next=snapshot(repo);assert.ok(!next.files.has('.env'));assert.ok(!next.files.has('linked'));assert.ok(!cleanCheckout(next));
  git('remote','set-url','origin','https://user:password@github.com/owner/example.git');
  assert.equal(originSlug(repo),null);
});
