import { fileURLToPath } from 'node:url';
import { run as runegrave } from './runegrave.mjs';
import { simulateHearth } from './hearth.mjs';
import { reviewedSnapshot, runReviewed } from './reviewed.mjs';

async function dominion(repo) {
  const snap = reviewedSnapshot(repo,'hdog960/aether-tactics-dominion','a327b2c48ff2f579035de8c0aaefafab7b6fdb36');
  const files = ['v30-net.js','tools/v471_network_qa.mjs'];
  const transport = await runReviewed(snap,files,{entry:files[1]});
  const worker = fileURLToPath(new URL('dominion-worker.mjs',import.meta.url));
  const engine = await runReviewed(snap,['v30-net.js','v45-engine.js','v30-campaign-data.js'],{worker});
  const {mock,checks} = JSON.parse(transport.stdout);
  const authority = JSON.parse(engine.stdout);
  return {scope:'offline simulated transport and game authority',revision:snap.sha,mock,
    pass:[...checks,...authority.checks].every(check=>check.pass),checks,authority,
    inputBlobs:{...transport.inputBlobs,...engine.inputBlobs}};
}

async function primal(repo) {
  const snap = reviewedSnapshot(repo,'hdog960/primal-knight','684f4233d98ee829006303b6f071daa9c82d3583');
  const entry = 'tests/progression-economy-cohorts.js';
  const {stdout,revision,inputBlobs} = await runReviewed(snap,['game.js','style.css','index.html',entry,'tests/asset-version.js'],
    {entry,timeout:90000});
  const marker = 'TWELVE-ATTEMPT EARNED ECONOMY COHORTS ';
  const row = stdout.split(/\r?\n/).find(line=>line.startsWith(marker));
  if (!row) throw Error('Missing reviewed earned economy cohort results.');
  const cohorts = JSON.parse(row.slice(marker.length));
  const sieges = cohorts.reduce((sum,cohort)=>sum+cohort.sessions.length,0);
  return {scope:'headless game economy with scripted play and earned rewards',revision,inputBlobs,
    pass:sieges === 72 && cohorts.length === 6,sieges,cohorts};
}

export async function run(args) {
  const [action,repo,days] = args;
  if (action === 'runegrave') return runegrave(args);
  if (action === 'hearth' && args.length <= 3) return simulateHearth(repo,days);
  if (action === 'dominion' && args.length === 2 && repo) return dominion(repo);
  if (action === 'primal' && args.length === 2 && repo) return primal(repo);
  throw Error('Use simulate runegrave|hearth|dominion|primal <repo>.');
}
