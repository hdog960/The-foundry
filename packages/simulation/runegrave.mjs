import { fileURLToPath } from 'node:url';
import { importRunegrave } from '../content/runegrave.mjs';
import { reviewedSnapshot, runReviewed } from './reviewed.mjs';

const reviewedFiles = [
  'js/run/firstSoul.js','js/core/rng.js','js/combat/soulbolts.js','js/physics/world.js',
  'js/enemies/encounters.js','js/health/mortalHearts.js','js/physics/fixedStep.js'
];
const worker = fileURLToPath(new URL('runegrave-worker.mjs',import.meta.url));

export async function run(args) {
  const [action,repo,seedPrefix = 'first-soul',rawRuns = '32'] = args;
  if (action !== 'runegrave' || !repo || args.length > 4 || !/^[a-zA-Z0-9_-]{1,40}$/.test(seedPrefix) ||
      !/^[1-9]\d{0,3}$/.test(rawRuns) || Number(rawRuns) > 2000)
    throw Error('Use simulate runegrave <repo> [seed-prefix] [1-2000 runs].');
  const snap = reviewedSnapshot(repo,'hdog960/runegrave','9a7ec72d6d83414141ff2c02aa20f22484afcb17');
  const catalog = importRunegrave(snap);
  const {stdout,inputBlobs} = await runReviewed(snap,reviewedFiles,{
    worker,args:[seedPrefix,rawRuns],
    fixtures:{'package.json':'{"type":"module"}','catalog.json':JSON.stringify(catalog)}
  });
  return {...JSON.parse(stdout),inputBlobs};
}
