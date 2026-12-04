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
import { checkpoint, resume } from '../packages/command/handoff.mjs';

const home = fileURLToPath(new URL('../',import.meta.url));
const usage = [
  'doctor', 'test [--mode FAST|FULL|RELEASE] [--base commit]', 'release',
  'guard <repo> --baseline file', 'audit <repo> [--adapter file]', 'adapter <repo> --adapter file',
  'context <repo> --topic domain [--adapter file]', 'debug <repo> [--scope file-or-directory] [--strict]',
  'checkpoint <repo> --mission file', 'resume <repo> --handoff file --owner id',
  'replay <repo> --scenario foldfarer-second-thumb-act --browser executable [--screenshot new-file.png]',
  'debug-package <repo> --report replay.json [--adapter file]',
  'content validate <catalog.json>', 'content batch <catalog.json> <drafts.json>',
  'content wiki <catalog.json> [minimum-stage]', 'content import-runegrave <repo>',
  'content import-bit-bazaar <repo> <chromium>',
  'visual help', 'simulate runegrave <repo> [seed-prefix] [runs]', 'simulate hearth <repo> [days]',
  'saves help', 'mobile help', 'commerce help'
];
async function main() {
  const [cmd,...args] = process.argv.slice(2);
  if (!cmd || ['help','--help','-h'].includes(cmd)) return {version:'0.1.0',commands:usage};
  if (cmd === 'content') {
    const [action,input,extra] = args;
    if (!input || args.length > 3) throw Error('Invalid content arguments. Run foundry help.');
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
    if (action === 'wiki') return wiki(catalog,extra);
    throw Error('Invalid content arguments. Run foundry help.');
  }
  const modules = {
    visual:()=>import('../packages/visual/cli.mjs'),
    simulate:()=>import('../packages/simulation/runegrave.mjs'),
    saves:()=>import('../packages/persistence/cli.mjs'),
    mobile:()=>import('../packages/mobile/cli.mjs'),
    commerce:()=>import('../packages/commerce/cli.mjs')
  };
  if (cmd === 'simulate' && args[0] === 'hearth' && args.length <= 3) {
    const { simulateHearth } = await import('../packages/simulation/hearth.mjs');
    const report = await simulateHearth(args[1],args[2]);
    if (!report.pass) process.exitCode=1;
    return report;
  }
  if (Object.hasOwn(modules,cmd)) {
    const { run } = await modules[cmd]();
    const report = await run(args);
    if (report.pass === false) process.exitCode=1;
    return report;
  }
  const flags = {doctor:[],test:['mode','base'],release:[],guard:['baseline'],audit:['adapter'],adapter:['adapter'],context:['adapter','topic'],debug:['scope','strict'],checkpoint:['mission'],resume:['handoff','owner'],
    replay:['scenario','browser','screenshot'],'debug-package':['report','adapter']};
  if (!Object.hasOwn(flags,cmd)) throw Error('Unknown command. Run foundry help.');
  const {positionals,values} = parseArgs({args,allowPositionals:true,options:Object.fromEntries(flags[cmd].map(k => [k,{type:k === 'strict'?'boolean':'string'}]))});
  if (positionals.length !== (['doctor','test','release'].includes(cmd)?0:1)) throw Error('Invalid arguments. Run foundry help.');
  if (cmd === 'doctor') {
    const git = spawnSync('git',['--version'],{encoding:'utf8',windowsHide:true});
    const match = /version (\d+)\.(\d+)/.exec(git.stdout ?? '');
    const supported = process.versions.node.split('.')[0] === '24' && !!match && (+match[1] > 2 || (+match[1] === 2 && +match[2] >= 48));
    if (!supported) process.exitCode=1;
    return {node:process.version,git:git.stdout?.trim(),supported,networkRequired:false};
  }
  if (cmd === 'test' || cmd === 'release') {
    const { buildTestPlan, releaseGate } = await import('../packages/command/test-plan.mjs');
    const plan = buildTestPlan(home,{mode:cmd === 'release' ? 'RELEASE' : values.mode,base:values.base});
    if (values.mode) console.error(JSON.stringify(plan));
    const result = spawnSync(process.execPath,['--test',...plan.testFiles],{cwd:home,stdio:'inherit',windowsHide:true});
    process.exitCode = result.status ?? 1;
    if (plan.selected === 'RELEASE') {
      const missingTools = ['FOUNDRY_TEST_CHROMIUM','FOUNDRY_PYTHON','FOUNDRY_TEST_FOLDFARER',
        'FOUNDRY_TEST_RUNEGRAVE','FOUNDRY_TEST_HEARTH'].filter(name=>!process.env[name]);
      const gate = releaseGate(readJSON(join(home,'docs','PROGRESS.json')),result.status===0,missingTools);
      process.exitCode = gate.pass ? 0 : 1;
      return gate;
    }
    return;
  }
  const snap = snapshot(realpathSync(resolve(positionals[0])));
  if (cmd === 'replay') {
    const { foldfarerAct } = await import('../packages/diagnostics/scenarios/foldfarer-act.mjs');
    if (!values.browser || values.scenario !== foldfarerAct.id) throw Error('Choose a reviewed scenario and supply the trusted Chromium executable with --browser.');
    if (originSlug(snap.root)?.toLowerCase() !== foldfarerAct.repository.toLowerCase() ||
        !foldfarerAct.revisions.includes(snap.sha)) throw Error('This scenario is available only for its two reviewed FoldFarer revisions.');
    const { runBrowserScenario } = await import('../packages/diagnostics/browser.mjs');
    const report = await runBrowserScenario({snap,scenario:foldfarerAct,executablePath:resolve(values.browser),screenshotPath:values.screenshot});
    if (!report.pass) process.exitCode=1;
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
  if (cmd === 'context') return context(snap,values.topic,adapter);
  if (cmd === 'debug') {
    const report = diagnose(snap,values.scope);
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
