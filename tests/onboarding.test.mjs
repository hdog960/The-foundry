import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, snapshot } from '../packages/core/snapshot.mjs';
import { loadAdapter } from '../packages/core/adapter.mjs';
import { onboardGame } from '../packages/command/onboarding.mjs';

const home = fileURLToPath(new URL('../',import.meta.url));

test('onboarding an unfamiliar game validates an opt-in adapter draft and never runs its scripts', () => {
  const root = mkdtempSync(join(tmpdir(),'foundry-onboard-'));
  const repo = join(root,'game');
  try {
    mkdirSync(join(repo,'tools'),{recursive:true});
    writeFileSync(join(repo,'tools','mobile-audit.mjs'),"import { writeFileSync } from 'node:fs';\nwriteFileSync('executed.txt','execution marker');\n");
    writeFileSync(join(repo,'AGENTS.md'),'Keep the existing save format.\n');
    writeFileSync(join(repo,'index.html'),'<!doctype html><title>Fixture</title>\n');
    writeFileSync(join(repo,'package.json'),JSON.stringify({scripts:{test:'node tools/mobile-audit.mjs'}}));
    git(repo,['init','--quiet']);
    git(repo,['add','.']);
    git(repo,['-c','user.name=Test','-c','user.email=test@localhost','commit','-qm','fixture']);
    git(repo,['remote','add','origin','https://github.com/example/7_unknown-game']);
    const snap = snapshot(repo);
    const report = onboardGame(home,snap,{topic:'mobile'});
    assert.equal(report.adapterStatus,'draft');
    assert.equal(report.baseline.sha,snap.sha);
    assert.equal(report.audit.manifest.scripts[0],'test');
    assert.deepEqual(report.context.authority,['AGENTS.md']);
    assert.ok(report.recommendedModules.includes('mobile'));
    assert.deepEqual(report.adapter.commands,{build:[],test:[]});
    assert.deepEqual(report.adapter.permissions,{discovery:'read-only',executeProjectCommands:false,commerce:'disabled'});
    const sidecar = join(root,'adapter.json');
    writeFileSync(sidecar,JSON.stringify(report.adapter));
    assert.equal(loadAdapter(sidecar,snap).repository,'example/7_unknown-game');
    assert.equal(onboardGame(home,snap,{topic:'debugging',adapter:sidecar}).adapterStatus,'provided');
    git(repo,['remote','set-url','origin','https://example.org/team/game']);
    assert.equal(onboardGame(home,snap,{topic:'debugging'}).adapterStatus,'unsupported-origin');
    assert.equal(git(repo,['status','--porcelain','--untracked-files=all']).toString(),'');
    assert.equal(snapshot(repo).sha,snap.sha);
  } finally { rmSync(root,{recursive:true,force:true}); }
});
