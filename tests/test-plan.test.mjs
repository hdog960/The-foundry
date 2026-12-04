import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTestPlan, qualifyRelease, releaseGate } from '../packages/command/test-plan.mjs';

test('full and release plans always include all Foundry suites',()=>{
  assert.deepEqual(buildTestPlan('unused',{mode:'FULL'}).testFiles,['tests/*.test.mjs']);
  assert.deepEqual(buildTestPlan('unused',{mode:'RELEASE'}).testFiles,['tests/*.test.mjs']);
  assert.throws(()=>buildTestPlan('unused',{mode:'FAST',base:'main'}),/base commit SHA/);
});
test('release gate requires all phases, tools and a passing suite',()=>{
  const phases=Array.from({length:9},(_,i)=>({name:'Phase '+i,status:i ? 'accepted' : 'partial'}));
  assert.deepEqual(releaseGate({phases,overallVerifiedPercent:95},true,[]).openPhases,['Phase 0']);
  phases[0].status='accepted';
  assert.equal(releaseGate({phases,overallVerifiedPercent:100},true,[]).pass,true);
  assert.equal(releaseGate({phases,overallVerifiedPercent:100},true,['missing tool']).pass,false);
  assert.equal(releaseGate({phases,overallVerifiedPercent:100},false,[]).pass,false);
});
test('toolkit release accepts exact local qualification while game deployment checks are blocked',()=>{
  const candidate='a'.repeat(40);
  const progress={phases:Array.from({length:9},()=>({status:'accepted'})),overallVerifiedPercent:100};
  const externalQualification={scope:'game-deployment',pass:false,gates:[{status:'blocked'}]};
  const campaign={formatVersion:1,candidate,pass:true,
    pins:Array.from({length:8},(_,i)=>({name:`game-${i}`,revision:candidate,expected:candidate,pass:true})),
    checks:[{id:'developer-onboarding',exitCode:0,expectedExit:0,pass:true},
      ...Array.from({length:35},(_,i)=>({id:`check-${i}`,exitCode:0,expectedExit:0,pass:true}))]};
  const evidence={candidate,cleanCheckout:true,campaign,externalQualification};
  const gate=qualifyRelease(progress,true,[],evidence);
  assert.equal(gate.pass,true);
  assert.equal(gate.exactCandidateCampaignPassed,true);
  assert.deepEqual(gate.externalQualification,externalQualification);
  assert.equal(qualifyRelease(progress,true,[],{...evidence,cleanCheckout:false}).pass,false);
  assert.equal(qualifyRelease(progress,true,[],{...evidence,campaign:{...campaign,candidate:'b'.repeat(40)}}).pass,false);
  assert.equal(qualifyRelease(progress,true,[],{...evidence,campaign:{...campaign,checks:campaign.checks.slice(1)}}).pass,false);
  assert.equal(qualifyRelease(progress,false,[],evidence).pass,false);
});
test('FAST selects domain tests for a scoped change and runs FULL for a dirty tree',()=>{
  const root=mkdtempSync(join(tmpdir(),'foundry-plan-'));
  try {
    const git=(...args)=>execFileSync('git',['-C',root,...args],{stdio:'pipe',encoding:'utf8'}).trim();
    git('init','-q');
    git('config','core.autocrlf','false');
    mkdirSync(join(root,'tests'));
    mkdirSync(join(root,'packages','visual'),{recursive:true});
    const asset=join(root,'packages','visual','cli.mjs');
    writeFileSync(join(root,'tests','visual.test.mjs'),'');
    writeFileSync(asset,'export const value=1;\n');
    git('add','.');
    git('-c','user.name=Test','-c','user.email=test@localhost','commit','-qm','base');
    const base=git('rev-parse','HEAD');
    writeFileSync(asset,'export const value=2;\n');
    git('add','.');
    git('-c','user.name=Test','-c','user.email=test@localhost','commit','-qm','visual change');
    assert.deepEqual(buildTestPlan(root,{mode:'FAST',base}).testFiles,['tests/visual.test.mjs']);
    writeFileSync(asset,'export const value=3;\n');
    assert.equal(buildTestPlan(root,{mode:'FAST',base}).selected,'FULL');
  } finally {rmSync(root,{recursive:true,force:true});}
});
