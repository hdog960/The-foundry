import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { git, snapshot } from '../core/snapshot.mjs';
import { cleanCheckout } from './handoff.mjs';

const owners = {
  diagnostics:['browser-replay','foundation','protection'],
  content:['content','simulation'],
  visual:['visual'],
  simulation:['content','simulation'],
  persistence:['persistence'],
  mobile:['browser-replay','mobile'],
  commerce:['commerce']
};
export function buildTestPlan(root,{mode = 'FULL',base} = {}) {
  if (!['FAST','FULL','RELEASE'].includes(mode)) throw Error('Choose FAST, FULL or RELEASE.');
  const full = {requested:mode,selected:'FULL',testFiles:['tests/*.test.mjs']};
  if (mode !== 'FAST') return {...full,selected:mode};
  if (!base || !/^[0-9a-f]{40,64}$/.test(base)) throw Error('FAST requires an explicit base commit SHA.');
  const snap = snapshot(root);
  if (!cleanCheckout(snap)) return {...full,reason:'working tree differs from committed snapshot'};
  const changed = git(root,['diff','--no-renames','--no-ext-diff','--no-textconv','--name-only','-z',base,snap.sha,'--'])
    .toString().split('\0').filter(Boolean);
  const tests = readdirSync(join(root,'tests')).filter(path=>path.endsWith('.test.mjs'));
  const selected = new Set();
  for (const path of changed) {
    if (path.startsWith('tests/') && tests.includes(path.slice(6))) {
      selected.add(path);
      continue;
    }
    if (/^(?:docs|evidence|examples)\//.test(path) || path.endsWith('.md')) continue;
    const group = /^packages\/([^/]+)\//.exec(path)?.[1];
    if (!Object.hasOwn(owners,group)) return {...full,reason:'shared or unmapped change'};
    const matching = tests.filter(file=>owners[group].some(prefix=>file.startsWith(prefix)));
    if (!matching.length) return {...full,reason:'mapped tests unavailable'};
    for (const testFile of matching) selected.add('tests/'+testFile);
  }
  if (!selected.size) selected.add('tests/foundation.test.mjs');
  return {requested:mode,selected:'FAST',base,revision:snap.sha,changed,testFiles:[...selected].sort()};
}

export function releaseGate(progress, testsPassed, missingTools) {
  if (!Array.isArray(progress.phases) || progress.phases.length !== 9) throw Error('Missing authoritative phase acceptance records.');
  const openPhases = progress.phases.filter(p=>p.status !== 'accepted').map(p=>p.name);
  return {mode:'RELEASE',testsPassed,missingTools,openPhases,
    pass:testsPassed && !missingTools.length && !openPhases.length && progress.overallVerifiedPercent === 100};
}
