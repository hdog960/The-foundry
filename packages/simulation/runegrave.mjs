import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawBlobs, snapshot } from '../core/snapshot.mjs';
import { importRunegrave } from '../content/runegrave.mjs';

const reviewedFiles = [
  'js/run/firstSoul.js','js/core/rng.js','js/combat/soulbolts.js','js/physics/world.js',
  'js/enemies/encounters.js','js/health/mortalHearts.js'
];
const worker = fileURLToPath(new URL('runegrave-worker.mjs',import.meta.url));

export async function run(args) {
  const [action,repo,seedPrefix = 'first-soul',rawRuns = '32'] = args;
  if (action !== 'runegrave' || !repo || args.length > 4 || !/^[a-zA-Z0-9_-]{1,40}$/.test(seedPrefix) ||
      !/^[1-9]\d{0,3}$/.test(rawRuns) || Number(rawRuns) > 2000)
    throw Error('Use simulate runegrave <repo> [seed-prefix] [1-2000 runs].');
  const snap = snapshot(realpathSync(repo));
  const catalog = importRunegrave(snap);
  const sources = rawBlobs(snap,reviewedFiles,2*1024*1024);
  if (sources.size !== reviewedFiles.length) throw Error('Simulation inputs are incomplete.');
  const work = await mkdtemp(join(tmpdir(),'foundry-simulation-'));
  try {
    await writeFile(join(work,'package.json'),'{"type":"module"}');
    await writeFile(join(work,'catalog.json'),JSON.stringify(catalog));
    for (const [path,bytes] of sources) {
      const target = join(work,path);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,bytes);
    }
    const subprocess = await promisify(execFile)(process.execPath,[
      '--permission','--allow-fs-read='+worker,'--allow-fs-read='+work,
      '--max-old-space-size=192',worker,work,seedPrefix,rawRuns
    ],{timeout:20000,windowsHide:true,maxBuffer:1024*1024,env:Object.fromEntries(
      Object.entries(process.env).filter(([name])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(name))
    )});
    return {...JSON.parse(subprocess.stdout),
      inputBlobs:Object.fromEntries(reviewedFiles.map(path=>[path,snap.files.get(path).hash]))};
  } finally {
    await rm(work,{recursive:true,force:true});
  }
}
