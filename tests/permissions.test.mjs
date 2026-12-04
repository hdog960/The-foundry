import { test } from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {snapshot} from '../packages/core/snapshot.mjs';
import {readJSON,loadAdapter} from '../packages/core/adapter.mjs';
import {cleanCheckout} from '../packages/command/handoff.mjs';
test('scope, line endings, JSON error redaction and origin checks fail closed',()=>{
 const root=mkdtempSync(join(tmpdir(),'foundry-boundary-')),repo=join(root,'fixture');
 try {
  mkdirSync(repo);mkdirSync(join(repo,'nested'));
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{stdio:'pipe'});
  git('init');git('config','core.autocrlf','false');writeFileSync(join(repo,'x'),'x\n');git('add','x');
  git('-c','user.email=test@localhost','-c','user.name=Test','commit','-qm','snapshot');
  assert.throws(()=>snapshot(join(repo,'nested')),/root/);
  const old=process.env.GIT_DIR;
  try {process.env.GIT_DIR=join(root,'other.git');assert.equal(snapshot(repo).files.size,1);}
  finally {if(old===undefined)delete process.env.GIT_DIR;else process.env.GIT_DIR=old;}
  const snap=snapshot(repo);assert.ok(cleanCheckout(snap));writeFileSync(join(repo,'x'),'x\r\n');assert.ok(!cleanCheckout(snap));
  const invalid=join(root,'bad.json');writeFileSync(invalid,'{"private-contents" BROKEN');
  assert.throws(()=>readJSON(invalid),e=>e.message==='Invalid JSON document.');
  assert.throws(()=>loadAdapter(new URL('../adapters/runegrave.json',import.meta.url),snap),/origin/);
 } finally {rmSync(root,{recursive:true,force:true});}
});
