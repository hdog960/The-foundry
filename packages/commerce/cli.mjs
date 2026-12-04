import { deepEqual } from 'node:assert/strict';
import { readJSON } from '../core/adapter.mjs';
import { originSlug, snapshot } from '../core/snapshot.mjs';
import { catalogPlan, identifier, purchaseLedger } from './purchases.mjs';
import { projectRevenue } from './revenue.mjs';
import { simulateSeasons } from './seasons.mjs';
import { runPilotIntegration } from './integration.mjs';

const pilots = {
  'hdog960/the-bit-bazaar':{
    revision:'426b534372affd7e3f2ca8f0b674cb12ab7bec1c',
    files:['MASTER_ROADMAP_LOCKED.md','QA_AUTOMATION_POLICY.md'],
    cue:'Keep earned-decoration spending and commercial ownership separate, with stable decoration IDs and existing save compatibility.'
  },
  'hdog960/aether-tactics-dominion':{
    revision:'a327b2c48ff2f579035de8c0aaefafab7b6fdb36',
    files:['DOMINION_ROADMAP.md','README.md'],
    cue:'Review competitive fairness before proposing any cosmetic mapping or real-money offering.'
  },
  'hdog960/primal-knight':{
    revision:'684f4233d98ee829006303b6f071daa9c82d3583',
    files:['docs/LOCKED_ROADMAP_010_TO_015.md','tests/progression-economy-cohorts.js'],
    cue:'Keep earned power, existing currencies and permanent gameplay ranks separate from store entitlements.'
  }
};

function auditPilot(project) {
  const origin = originSlug(project.root);
  const pilot = pilots[origin?.toLowerCase()];
  if (!pilot || pilot.revision !== project.sha) throw Error('Checkout is outside the three pinned commerce audits.');
  const sources = pilot.files.map(path=>{
    const pinned = project.files.get(path);
    if (!pinned) throw Error('A pinned commerce review file is missing.');
    return {path,hash:pinned.hash};
  });
  return {scope:'read-only project discovery',commerceMode:'disabled',repository:origin,revision:project.sha,
    sources,designReview:pilot.cue};
}

async function runSandbox(fixture) {
  if (fixture?.plan?.mode !== 'sandbox' || !fixture.assertions || !Array.isArray(fixture.steps) ||
      fixture.steps.length > 1000 || !identifier(fixture.account)) throw Error('Expected a purchase sandbox fixture.');
  const assertions = new Map(Object.entries(fixture.assertions));
  const verify = assertion=>{
    if (!assertions.has(assertion)) throw Error('Unrecognized test assertion.');
    return assertions.get(assertion);
  };
  const makeLedger = ()=>purchaseLedger(fixture.plan,{account:fixture.account,verify});
  let ledger = makeLedger();
  const observations = [];
  for (const step of fixture.steps) {
    let outcome, pass;
    if (step.kind === 'transaction') outcome = await ledger.apply(step.assertion);
    else if (step.kind === 'offline-view') outcome = {result:'cached',entitlements:ledger.ownership()};
    else if (step.kind === 'restart') {
      if (!Array.isArray(step.restore) || step.restore.length > 1000) throw Error('Restart requires bounded authority replay input.');
      ledger = makeLedger();
      for (const assertion of step.restore) {
        const replay = await ledger.apply(assertion);
        if (!['applied','duplicate','stale'].includes(replay.result)) throw Error('Authority replay failed in restart simulation.');
      }
      outcome = {result:'restarted',entitlements:ledger.ownership()};
    } else throw Error('Unknown purchase fixture step.');

    try { deepEqual(outcome,step.expected); pass = true; } catch { pass = false; }
    observations.push({kind:step.kind,pass,...outcome});
  }
  return {scope:'offline mock-provider purchase fixture',pass:observations.length > 0 && observations.every(o=>o.pass),observations};
}

export async function run(args) {
  if (!args.length || (args.length === 1 && ['help','--help'].includes(args[0])))
    return {commands:['catalog <plan.json>','seasons <calendar.json>','sandbox <fixture.json>',
      'revenue <scenario.json>','audit <game-repo>','integrate <game-repo>']};
  if (args.length !== 2) throw Error('Use commerce catalog|seasons|sandbox|revenue <json-file> or commerce audit|integrate <repository>.');
  const [action,path] = args;
  if (action === 'audit' || action === 'integrate') {
    const project = snapshot(path);
    const audit = auditPilot(project);
    return action === 'audit' ? audit : runPilotIntegration(project,audit);
  }
  if (action === 'catalog') return catalogPlan(readJSON(path));
  if (action === 'seasons') return simulateSeasons(readJSON(path));
  if (action === 'sandbox') return runSandbox(readJSON(path));
  if (action === 'revenue') return projectRevenue(readJSON(path));
  throw Error('Unknown commerce command.');
}
