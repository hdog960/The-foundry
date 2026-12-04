#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { originSlug, snapshot } from '../packages/core/snapshot.mjs';
import { loadAdapter, readJSON } from '../packages/core/adapter.mjs';
import { audit, context } from '../packages/intelligence/index.mjs';
import { diagnose } from '../packages/diagnostics/static.mjs';
import { protectedAssets } from '../packages/diagnostics/protection.mjs';
import { checkpoint, cleanCheckout, resume } from '../packages/command/handoff.mjs';

const home = fileURLToPath(new URL('../',import.meta.url));
function environment() {
  const git = spawnSync('git',['--version'],{encoding:'utf8',windowsHide:true});
  const match = /version (\d+)\.(\d+)/.exec(git.stdout ?? '');
  const supported = process.versions.node.split('.')[0] === '24' && !!match && (+match[1] > 2 || (+match[1] === 2 && +match[2] >= 48));
  return {node:process.version,git:git.stdout?.trim(),supported,networkRequired:false};
}
const usage = [
  'doctor', 'test [--mode FAST|FULL|RELEASE] [--base commit]', 'release [--campaign campaign.json]',
  'onboard <repo> --expect foundry-sha [--topic domain] [--adapter file]',
  'campaign <portfolio-parent> --browser executable --python executable --expect candidate-sha',
  'guard <repo> --baseline file', 'audit <repo> [--adapter file]', 'adapter <repo> --adapter file',
  'context <repo> --topic domain [--adapter file] [--recent]', 'debug <repo> [--scope file-or-directory] [--strict] [--deep]',
  'typecheck <repo> [--scope file-or-directory] [--strict]',
  'checkpoint <repo> --mission file', 'resume <repo> --handoff file --owner id',
  'replay <repo> --scenario foldfarer-second-thumb-act|foldfarer-first-fold --browser executable [--screenshot new-file.png]',
  'replay <repo> --scenario foldfarer-first-fold --engine webkit [--screenshot new-file.png]',
  'reduce-replay <repo> --browser executable',
  'debug-package <repo> --report replay.json [--adapter file]',
  'content validate <catalog.json>', 'content batch <catalog.json> <drafts.json>',
  'content wiki <catalog.json> [minimum-stage] [public|spoilers|developer]', 'content import-runegrave <repo>',
  'content import-bit-bazaar <repo> <chromium>',
  'content author <catalog.json> <batch.json>', 'content qualify-runegrave <repo> <batch.json>',
  'content dialogue <quest.json> [catalog.json]',
  'visual help', 'simulate runegrave <repo> [seed-prefix] [runs]', 'simulate hearth <repo> [days]',
  'simulate dominion <repo>', 'simulate primal <repo>',
  'saves help', 'mobile help', 'commerce help'
];
async function main() {
  const [cmd,...args] = process.argv.slice(2);
  if (!cmd || ['help','--help','-h'].includes(cmd)) return {version:readJSON(join(home,'package.json')).version,commands:usage};
  if (cmd === 'content') {
    const [action,input,extra,audience] = args;
    if (!input || args.length > (action === 'wiki' ? 4 : 3)) throw Error('Invalid content arguments. Run foundry help.');
    if (['author','qualify-runegrave','dialogue'].includes(action)) {
      const { run } = await import('../packages/content/cli.mjs');
      const report = await run(args);
      if (report.pass === false) process.exitCode=1;
      return report;
    }
    const { inspectCatalog, appendDrafts, wiki } = await import('../packages/content/catalog.mjs');
    if (action === 'import-runegrave' && !extra) {
      const { importRunegrave } = await import('../packages/content/runegrave.mjs');
      const catalog = importRunegrave(snapshot(realpathSync(resolve(input))));
      if (!inspectCatalog(catalog).pass) throw Error('Imported Runegrave catalog failed validation.');
      return catalog;
    }
    if (action === 'import-bit-bazaar' && extra) {
      const { importBitBazaar } = await import('../packages/content/bit-bazaar.mjs');
      const result = await importBitBazaar(snapshot(realpathSync(resolve(input))),resolve(extra));
      if (!result.pass) process.exitCode=1;
      return result;
    }
    const catalog = readJSON(input);
    if (action === 'validate' && !extra) {
      const report = inspectCatalog(catalog);
      if (!report.pass) process.exitCode=1;
      return report;
    }
    if (action === 'batch' && extra) return appendDrafts(catalog,readJSON(extra));
    if (action === 'wiki') return wiki(catalog,extra,audience);
    throw Error('Invalid content arguments. Run foundry help.');
  }
  const modules = {
    visual:()=>import('../packages/visual/cli.mjs'),
    simulate:()=>import('../packages/simulation/cli.mjs'),
    saves:()=>import('../packages/persistence/cli.mjs'),
    mobile:()=>import('../packages/mobile/cli.mjs'),
    commerce:()=>import('../packages/commerce/cli.mjs')
  };
  if (Object.hasOwn(modules,cmd)) {
    const { run } = await modules[cmd]();
    const report = await run(args);
    if (report.pass === false) process.exitCode=1;
    return report;
  }
  const flags = {doctor:[],test:['mode','base'],release:['campaign'],onboard:['expect','topic','adapter'],guard:['baseline'],audit:['adapter'],adapter:['adapter'],context:['adapter','topic','recent'],debug:['scope','strict','deep'],checkpoint:['mission'],resume:['handoff','owner'],
    replay:['scenario','browser','screenshot','engine'],'reduce-replay':['browser'],'debug-package':['report','adapter'],typecheck:['scope','strict'],
    campaign:['browser','python','expect']};
  if (!Object.hasOwn(flags,cmd)) throw Error('Unknown command. Run foundry help.');
  const {positionals,values} = parseArgs({args,allowPositionals:true,options:Object.fromEntries(flags[cmd].map(k => [k,{type:['strict','deep','recent'].includes(k)?'boolean':'string'}]))});
  if (positionals.length !== (['doctor','test','release'].includes(cmd)?0:1)) throw Error('Invalid arguments. Run foundry help.');
  if (cmd === 'doctor') {
    const report = environment();
    if (!report.supported) process.exitCode=1;
    return report;
  }
  if (cmd === 'test' || cmd === 'release') {
    const { buildTestPlan, qualifyRelease } = await import('../packages/command/test-plan.mjs');
    const plan = buildTestPlan(home,{mode:cmd === 'release' ? 'RELEASE' : values.mode,base:values.base});
    if (values.mode) console.error(JSON.stringify(plan));
    const result = spawnSync(process.execPath,['--test',...plan.testFiles],{cwd:home,stdio:'inherit',windowsHide:true});
    process.exitCode = result.status ?? 1;
    if (plan.selected === 'RELEASE') {
      const missingTools = ['FOUNDRY_TEST_CHROMIUM','FOUNDRY_PYTHON','FOUNDRY_TEST_FOLDFARER',
        'FOUNDRY_TEST_RUNEGRAVE','FOUNDRY_TEST_HEARTH','FOUNDRY_TEST_BIT_BAZAAR',
        'FOUNDRY_TEST_DOMINION','FOUNDRY_TEST_PRIMAL'].filter(name=>!process.env[name]);
      const { assessExternalQualification } = await import('../packages/command/external-qualification.mjs');
      const candidate = snapshot(home);
      const gate = qualifyRelease(readJSON(join(home,'docs','PROGRESS.json')),result.status===0,missingTools,{
        candidate:candidate.sha,
        cleanCheckout:cleanCheckout(candidate),
        campaign:values.campaign && readJSON(values.campaign),
        externalQualification:assessExternalQualification(readJSON(join(home,'docs','RELEASE_QUALIFICATION.json')))
      });
      process.exitCode = gate.pass ? 0 : 1;
      return gate;
    }
    return;
  }
  if (cmd === 'campaign') {
    const { runCampaign } = await import('../packages/command/campaign.mjs');
    const report = await runCampaign(home,{root:positionals[0],...values});
    if (!report.pass) process.exitCode=1;
    return report;
  }
  if (cmd === 'onboard') {
    const runtime = environment();
    if (!runtime.supported) throw Error('Onboarding requires Node 24 and Git 2.48 or newer.');
    const foundry = snapshot(realpathSync.native(home));
    if (foundry.sha !== values.expect || originSlug(foundry.root)?.toLowerCase() !== 'hdog960/the-foundry' || !cleanCheckout(foundry))
      throw Error('Onboarding requires the clean Foundry checkout at the authenticated --expect SHA.');
    const { onboardGame } = await import('../packages/command/onboarding.mjs');
    const game = snapshot(realpathSync.native(resolve(positionals[0])));
    return {foundry:{sha:foundry.sha,version:readJSON(join(home,'package.json')).version},environment:runtime,
      ...onboardGame(home,game,values)};
  }
  const snap = snapshot(realpathSync(resolve(positionals[0])));
  if (cmd === 'replay' || cmd === 'reduce-replay') {
    const { foldfarerAct } = await import('../packages/diagnostics/scenarios/foldfarer-act.mjs');
    const { foldfarerCampaign } = await import('../packages/diagnostics/scenarios/foldfarer-campaign.mjs');
    const scenario = cmd === 'reduce-replay' ? foldfarerAct : [foldfarerAct,foldfarerCampaign].find(item=>item.id === values.scenario);
    const engine=values.engine ?? 'chromium';
    if (!scenario || !['chromium','webkit'].includes(engine) ||
        (engine==='chromium' && !values.browser) ||
        (engine==='webkit' && (scenario!==foldfarerCampaign || values.browser)))
      throw Error('Choose a reviewed Chromium scenario with --browser, or use the installed WebKit engine for foldfarer-first-fold.');
    if (originSlug(snap.root)?.toLowerCase() !== scenario.repository.toLowerCase() ||
        !scenario.revisions.includes(snap.sha)) throw Error(scenario === foldfarerAct ?
          'This scenario is available only for its two reviewed FoldFarer revisions.' : 'Campaign requires its reviewed FoldFarer revision.');
    const { runBrowserScenario } = await import('../packages/diagnostics/browser.mjs');
    const executablePath = values.browser ? resolve(values.browser) : undefined;
    if (cmd === 'reduce-replay') {
      const { reduceReplay } = await import('../packages/diagnostics/reduction.mjs');
      const result = await reduceReplay(['inspect-journal','inspect-actor'],warmups=>
        runBrowserScenario({snap,scenario:{...scenario,warmups},executablePath}));
      return result;
    }
    const report = await runBrowserScenario({snap,scenario,executablePath,screenshotPath:values.screenshot,engine});
    if (!report.pass) process.exitCode=report.setupError ? 2 : 1;
    return report;
  }
  const adapter = values.adapter ? loadAdapter(values.adapter,snap) : null;
  if (cmd === 'debug-package' && values.report) {
    const { packageReplay } = await import('../packages/diagnostics/package.mjs');
    return packageReplay(snap,readJSON(values.report),adapter);
  }
  if (cmd === 'adapter') {
    if (!adapter) throw Error('Supply --adapter file.');
    return {validated:true,id:adapter.id,sha:snap.sha};
  }
  if (cmd === 'guard' && values.baseline) {
    const report = protectedAssets(snap,readJSON(values.baseline));
    if (!report.pass) process.exitCode=1;
    return report;
  }
  if (cmd === 'audit') return audit(snap,adapter);
  if (cmd === 'context') return context(snap,values.topic,adapter,24,{includeRecent:values.recent});
  if (cmd === 'debug') {
    const report = diagnose(snap,values.scope);
    if (values.deep) {
      const { inspectContracts } = await import('../packages/diagnostics/contracts.mjs');
      report.extended = inspectContracts(snap,values.scope);
      report.completeWithinLimits &&= report.extended.completeWithinLimits;
    }
    if (values.strict && (!report.completeWithinLimits || report.findings.some(f=>f.confidence==='confirmed'))) process.exitCode=1;
    return report;
  }
  if (cmd === 'typecheck') {
    const { diagnoseTypes } = await import('../packages/diagnostics/types.mjs');
    const report = diagnoseTypes(snap,values.scope);
    if (values.strict && (!report.completeWithinLimits || report.findings.some(f=>f.confidence==='confirmed'))) process.exitCode=1;
    return report;
  }
  if (cmd === 'checkpoint' && values.mission) return checkpoint(snap,readJSON(values.mission));
  if (cmd === 'resume' && values.handoff && values.owner) return resume(snap,readJSON(values.handoff),values.owner);
  throw Error('Missing required option. Run foundry help.');
}
try {
  const report = await main();
  if (report !== undefined) console.log(JSON.stringify(report,null,2));
} catch (e) { console.error(JSON.stringify({error:e.message})); process.exitCode=2; }
