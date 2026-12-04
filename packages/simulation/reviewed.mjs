import { execFile } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { originSlug, rawBlobs, snapshot } from '../core/snapshot.mjs';

export function reviewedSnapshot(repo, repository, revision) {
  const snap = snapshot(realpathSync(repo));
  if (snap.sha !== revision || originSlug(snap.root)?.toLowerCase() !== repository)
    throw Error(`Simulation requires the reviewed ${repository} repository pin.`);
  return snap;
}

export async function runReviewed(snap, files, {entry, worker, args = [], fixtures = {}, timeout = 30000}) {
  const sources = rawBlobs(snap,files,2*1024*1024);
  if (sources.size !== files.length) throw Error('Reviewed simulation inputs are incomplete.');
  const work = await mkdtemp(join(tmpdir(),'foundry-game-simulation-'));
  try {
    for (const [path,bytes] of [...sources,...Object.entries(fixtures)]) {
      const target = join(work,path);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,bytes,{flag:'wx'});
    }
    const executable = worker ?? join(work,entry);
    const readPermissions = worker ? ['--allow-fs-read='+worker] : [];
    const {stdout} = await promisify(execFile)(process.execPath,[
      '--permission','--allow-fs-read='+work,...readPermissions,
      '--max-old-space-size=192',executable,...args
    ],{
      cwd:work,timeout,windowsHide:true,maxBuffer:1024*1024,
      env:Object.fromEntries(Object.entries(process.env).filter(([name])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(name)))
    });
    return {stdout,revision:snap.sha,inputBlobs:Object.fromEntries(files.map(path=>[path,snap.files.get(path).hash]))};
  } finally {
    await rm(work,{recursive:true,force:true});
  }
}
