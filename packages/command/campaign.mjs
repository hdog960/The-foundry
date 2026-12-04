import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { snapshot, blobs } from '../core/snapshot.mjs';
import { cleanCheckout } from './handoff.mjs';

const execute=promisify(execFile);

export async function runCampaign(home,{root,browser,python,expect}) {
  if (!root || !browser || !python || !/^[a-f0-9]{40}$/.test(expect ?? '')) throw Error('Campaign requires portfolio parent, trusted browser and Python executables, and the exact candidate SHA.');
  root=resolve(root);
  const foundry=snapshot(home);
  if (foundry.sha !== expect || !cleanCheckout(foundry)) throw Error('Campaign requires the exact clean Foundry checkout.');
  const portfolio=JSON.parse(blobs(foundry,['evidence/portfolio.json']).get('evidence/portfolio.json'));
  const pins=portfolio.projects.map(project=>{
    const name=project.repository.split('/').at(-1), dir=join(root,name);
    const revision=existsSync(dir) ? snapshot(dir).sha : null;
    return {name,revision,expected:project.sha,pass:revision===project.sha};
  });
  if (pins.some(p=>!p.pass)) return {formatVersion:1,candidate:foundry.sha,pass:false,pins,checks:[],reason:'game-revision-mismatch'};
  const scratch=await mkdtemp(join(tmpdir(),'foundry-campaign-'));
  const game=name=>join(root,name), cli=join(home,'bin','foundry.mjs'), cwd=home;
  const chrome=resolve(browser), commands=[];
  const add=(id,args,verify,expectedExit=0,script=cli)=>commands.push({id,args,verify,expectedExit,script});
  const yes=report=>report.pass===true;
  add('portfolio-index',[root],report=>report.projects.length===pins.length,0,join(home,'tools','portfolio.mjs'));
  add('developer-onboarding',['onboard',game('Runegrave'),'--expect',foundry.sha,'--topic','simulation'],report=>
    report.foundry.sha===foundry.sha && report.adapterStatus==='bundled' && report.adapter.permissions.discovery==='read-only' &&
    report.baseline.sha===pins.find(pin=>pin.name==='Runegrave').revision && report.recoveredTools.length>0);
  for (const project of pins)
    add('static-entrypoint/'+project.name,['debug',game(project.name),'--scope','index.html','--strict'],
      report=>report.sha===project.revision && report.completeWithinLimits);
  add('runegrave-types',['typecheck',game('Runegrave'),'--scope','src','--strict'],report=>report.checked===85 && !report.findings.length);
  const historical=['before','after'];
  for (const side of historical) add('foldfarer-act/'+side,['replay',game('foldfarer-act-'+side),
    '--browser',chrome,'--scenario','foldfarer-second-thumb-act'],report=>report.pass===(side==='after') && report.runtimeErrors===0,side==='before'?1:0);
  add('foldfarer-campaign',['replay',game('Fold-farer'),'--browser',chrome,'--scenario','foldfarer-first-fold'],yes);
  if (process.env.FOUNDRY_TEST_WEBKIT === '1')
    add('foldfarer-webkit-campaign',['replay',game('Fold-farer'),'--engine','webkit','--scenario','foldfarer-first-fold'],
      report=>report.pass && report.browser?.engine==='webkit');
  add('foldfarer-offline',['mobile','offline-foldfarer',game('Fold-farer'),'--browser',chrome],yes);
  add('foldfarer-phone-layout',['mobile','audit-foldfarer',game('Fold-farer'),'--browser',chrome,'--profile','iphone-safe-area'],
    report=>report.pass===false && report.reports.length===1 &&
      report.reports[0].actual==='touch-target-size #journalButton',1);
  add('foldfarer-tablet-layout',['mobile','audit-foldfarer',game('Fold-farer'),'--browser',chrome,'--profile','tablet-landscape'],yes);
  add('foldfarer-native-preparation',['mobile','prepare-foldfarer',game('Fold-farer'),'--output',join(scratch,'native'),
    '--app-id','com.example.foundrycampaign','--app-name','Foundry Qualification'],yes);
  add('foldfarer-native-asset-integrity',['mobile','verify-shell',join(scratch,'native')],yes);
  add('bit-bazaar-runtime-content',['content','import-bit-bazaar',game('The-Bit-Bazaar'),chrome],
    report=>report.pass && report.distinctThumbnails===180 && report.verification.distinctEntries===180);
  add('bit-bazaar-historical-saves',['saves','verify-bit-bazaar',game('The-Bit-Bazaar')],report=>report.pass && report.checked.length===8);
  add('bit-bazaar-browser-saves',['saves','verify-bit-bazaar-browser',game('The-Bit-Bazaar'),'--browser',chrome],yes);
  add('runegrave-authored-build',['content','qualify-runegrave',game('Runegrave'),join(home,'examples','content','runegrave-room-authoring.json')],
    report=>report.pass && report.gameTests.pass && report.build.pass);
  add('runegrave-routes',['simulate','runegrave',game('Runegrave'),'first-soul','2000'],
    report=>report.pass && report.replaySha256==='36d33e948bb659572ac292948bd253212170689e3f4c3f04ee207064b3fa821f');
  add('dominion-transport-and-authority',['simulate','dominion',game('aether-tactics-dominion')],yes);
  add('primal-earned-economy',['simulate','primal',game('Primal-Knight')],report=>report.pass&&report.sieges===72);
  add('hearth-regular-aging',['simulate','hearth',game('Hearth-and-harbor'),'560'],
    report=>report.pass && report.saveCycles===20);
  add('hearth-aging-cap',['simulate','hearth',game('Hearth-and-harbor'),'9000'],
    report=>report.problem?.reason==='milestone-count-without-age-progress' && report.problem.day===8405,1);
  add('veilward-protected-art',['guard',game('Vielward'),'--baseline',
    join(game('Vielward'),'docs','overworld','protected_assets.json')],yes);
  add('veilward-atlas',['visual','build',join(game('Vielward'),'assets'),join(home,'examples','visual','veilward-wanderer.json'),join(scratch,'veilward')],
    report=>report.issues===0 && report.frames===32 && report.animations===8);
  add('primal-atlas',['visual','build',join(game('Primal-Knight'),'assets','menu'),join(home,'examples','visual','primal-menu.json'),join(scratch,'primal')],
    report=>report.issues===0 && report.frames===11);
  add('commerce-purchase-fixture',['commerce','sandbox',join(home,'examples','commerce','purchase-sandbox.json')],yes);
  add('commerce-season-boundaries',['commerce','seasons',join(home,'examples','commerce','season-calendar.json')],yes);
  for (const repo of ['The-Bit-Bazaar','aether-tactics-dominion','Primal-Knight'])
    add('commerce-durable/'+repo,['commerce','integrate',game(repo)],report=>report.pass &&
      report.gameSaveSha256After===report.gameSaveSha256Before && report.fixtureStages.length===4);
  const started=performance.now(), checks=[];
  try {
    for (const {id,args,verify,expectedExit,script} of commands) {
      const startedCheck=performance.now();
      let code=0, stdout='', failure;
      try {
        const result=await execute(process.execPath,[script,...args],{cwd,env:{...process.env,FOUNDRY_PYTHON:resolve(python)},
          timeout:120000,maxBuffer:3*1024*1024,windowsHide:true});
        stdout=result.stdout;
      } catch (error) {
        code=Number.isInteger(error.code) ? error.code : null;
        stdout=error.stdout ?? '';
        if (error.killed) failure='timeout';
      }
      let match=false;
      if (code===expectedExit) {
        try { match=Boolean(verify(JSON.parse(stdout))); }
        catch { failure='invalid-evidence'; }
      }
      checks.push({id,pass:match,expectedExit,exitCode:code,elapsedMs:Math.round(performance.now()-startedCheck),failure});
    }
    return {formatVersion:1,candidate:foundry.sha,pass:checks.every(check=>check.pass),pins,checks,
      elapsedMs:Math.round(performance.now()-started),
      scope:'Reviewed local portfolio campaign. Historical failures must match their expected evidence. Owner and platform gates remain separate.'};
  } finally {await rm(scratch,{recursive:true,force:true});}
}
