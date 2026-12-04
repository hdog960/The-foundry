import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import { originSlug, rawBlobs, snapshot } from '../core/snapshot.mjs';

export const game='hdog960/The-Bit-Bazaar';
const reviewStamp='426b534372affd7e3f2ca8f0b674cb12ab7bec1c';
const entry='tests/phase4-v049.test.cjs';
const paths=[entry,'assets/boot-recovery-v0.49.js','assets/save-manager-v0.49.js',
  'preview-v0.49.0.html','baseline-v0.49.0-lowfx.html','game-v0.49.0.js',
  'game-v0.49.0-lowfx.js','style-v0.49.0.css','sw.js'];
const passMarker='PASS v0.49: fresh/legacy/modern boots, corrupt source quarantine, raw export, safe Files restore, previous backup preservation, double-confirm reset, normal/Low FX/PWA wiring.';
const execute = promisify(execFile);

export function bitBazaarSnapshot(repo) {
  const snap=snapshot(repo);
  if (originSlug(snap.root)?.toLowerCase() !== game.toLowerCase() || snap.sha !== reviewStamp)
    throw Error('Bit Bazaar persistence verification requires the reviewed repository pin.');
  return snap;
}

export async function verifyBitBazaar(repo) {
  const snap=bitBazaarSnapshot(repo);
  const inputs=rawBlobs(snap,paths);
  if (inputs.size !== paths.length) throw Error('Required historical fixtures are missing.');
  const root=await mkdtemp(join(tmpdir(),'foundry-bazaar-'));
  const started=performance.now();
  try {
    for (const [path,bytes] of inputs) {
      const target=join(root,path);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,bytes,{flag:'wx'});
    }
    const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(key)));
    const args=['--permission','--allow-fs-read='+root,join(root,entry)];
    let pass=false;
    try {
      const result=await execute(process.execPath,args,{cwd:root,env,encoding:'utf8',timeout:10000,maxBuffer:64*1024,windowsHide:true});
      pass=result.stdout.trim()===passMarker && !result.stderr.trim();
    } catch (error) {
      if (error.killed) throw Error('Historical fixture timed out.');
    }
    return {formatVersion:1,namespace:'bit-bazaar-save-v3',repository:game,revision:snap.sha,pass,
      historicalNamespaces:['bit-bazaar-save-v1','bit-bazaar-save-v3'],payloadVersion:1,
      method:'Original game regression on committed bytes copied to a disposable directory with synthetic browser storage and download stubs',
      checked:pass?['fresh, legacy and modern boot','corrupt-save quarantine with raw byte preservation',
        'raw backup export','restoration from a synthetic Files backup','previous good backup preservation',
        'canceled reset leaves progress intact','deliberate double confirmation','historical app and service-worker source wiring']:[],
      elapsedMs:Math.round(performance.now()-started),blobIds:Object.fromEntries(paths.map(path=>[path,snap.files.get(path).hash]))};
  } finally { await rm(root,{recursive:true,force:true}); }
}
