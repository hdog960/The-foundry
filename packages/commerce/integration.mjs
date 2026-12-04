import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { blobs } from '../core/snapshot.mjs';

const execute = promisify(execFile);
const worker = fileURLToPath(new URL('integration-worker.mjs',import.meta.url));
const packageDir = fileURLToPath(new URL('.',import.meta.url));
const calendar = fileURLToPath(new URL('../../examples/commerce/season-calendar.json',import.meta.url));
const specs = {
  'hdog960/the-bit-bazaar':{
    app:'bit-bazaar-mock',slot:'showcase-overlay',
    contracts:{
      'game-v0.62.0.js':['bit-bazaar-save-v3'],
      'assets/decor-runtime-v0.52.js':['function perfectRows()', 'next.decor.owned.push(id)']
    },
    save:{version:1,rows:[{perfect:true}],decor:{owned:['fixture-earned-decor'],placed:[]}}
  },
  'hdog960/aether-tactics-dominion':{
    app:'dominion-mock',slot:'profile-overlay',
    contracts:{'v45-engine.js':['aether-dominion-profile-v21','function profileSummary()', 'DECK_SIZE=24','order?.rev===revision']},
    save:{profile:{level:2,xp:25,gold:10},deck:['fixture-owned-unit'],battle:{version:4,turn:0,energy:[3,3]}}
  },
  'hdog960/primal-knight':{
    app:'primal-knight-mock',slot:'lobby-overlay',
    contracts:{'game.js':['primal_knight_onslaught_save_v1','function prosperityLedgerQuote(', 'function purchaseProsperityLedgerRank(']},
    save:{gold:520,essence:180,knowledge:60,sigils:0,training:{essence:0},research:{studies:0},stations:{midas:0}}
  }
};

export async function runPilotIntegration(project, audit) {
  const spec = specs[audit.repository.toLowerCase()];
  if (!spec) throw Error('No reviewed commerce integration fixture.');
  const sources = blobs(project,Object.keys(spec.contracts),2*1024*1024);
  const inputBlobs = Object.entries(spec.contracts).map(([path,markers])=>{
    const source = sources.get(path);
    if (!source || !markers.every(marker=>source.includes(marker)))
      throw Error('The reviewed game boundary input is missing or invalid.');
    return {path,hash:project.files.get(path).hash};
  });
  const directory = await mkdtemp(join(tmpdir(),'foundry-commerce-integration-'));
  try {
    await writeFile(join(directory,'game-save.json'),JSON.stringify(spec.save),{flag:'wx'});
    const stages = [];
    for (const stage of ['started','recovered','interrupted','reconciled']) {
      try {
        const {stdout} = await execute(process.execPath,[
          '--permission','--allow-fs-read='+packageDir,'--allow-fs-read='+calendar,
          '--allow-fs-read='+directory,'--allow-fs-write='+directory,'--max-old-space-size=192',worker,directory,spec.app,spec.slot,stage
        ],{timeout:10000,windowsHide:true,maxBuffer:64*1024,
          env:Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(name)))});
        if (stage === 'interrupted') throw Error('Expected simulated process termination.');
        stages.push(JSON.parse(stdout));
      } catch (error) {
        if (stage !== 'interrupted' || error.code !== 73) throw error;
        stages.push({stage,checks:['process terminated during uncommitted transaction']});
      }
    }
    const initialSave = stages[0].gameSaveSha256;
    const finalSave = stages.at(-1).gameSaveSha256;
    return {scope:'representative offline integration with synthetic gameplay state and mock providers',
      repository:audit.repository,revision:project.sha,commerceMode:'disabled',fixtureMode:'sandbox',slot:spec.slot,
      pass:initialSave === finalSave,gameSaveSha256Before:initialSave,gameSaveSha256After:finalSave,
      fixtureStages:stages,inputBlobs};
  } finally {
    await rm(directory,{recursive:true,force:true});
  }
}
