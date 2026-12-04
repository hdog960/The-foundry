import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawBlobs, originSlug, snapshot } from '../core/snapshot.mjs';

const worker = fileURLToPath(new URL('hearth-worker.mjs',import.meta.url));
const reviewedRevision = '91c534a86aa86b8459e991627f2dcde66e7ffa18';
const path = 'life-seasons-v2536.js';
export async function simulateHearth(repo, days = '560') {
  if (!repo || !/^[1-9]\d{0,3}$/.test(days) || Number(days) > 9999) throw Error('Use simulate hearth <repo> [1-9999 days].');
  const snap = snapshot(realpathSync(repo));
  if (snap.sha !== reviewedRevision || originSlug(snap.root)?.toLowerCase() !== 'hdog960/hearth-and-harbor')
    throw Error('Hearth & Harbor simulation requires the reviewed repository pin.');
  const bytes = rawBlobs(snap,[path],256*1024).get(path);
  if (!bytes) throw Error('The reviewed aging hook is missing.');
  const work = await mkdtemp(join(tmpdir(),'foundry-hearth-'));
  try {
    const source = join(work,path);
    await writeFile(source,bytes,{flag:'wx'});
    const result = await promisify(execFile)(process.execPath,['--permission','--allow-fs-read='+worker,
      '--allow-fs-read='+source,'--max-old-space-size=192',worker,source,days],{
      timeout:15000,windowsHide:true,maxBuffer:256*1024,env:Object.fromEntries(
        Object.entries(process.env).filter(([key])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(key)))
    });
    return {...JSON.parse(result.stdout),revision:snap.sha,inputBlob:snap.files.get(path).hash};
  } finally { await rm(work,{recursive:true,force:true}); }
}
