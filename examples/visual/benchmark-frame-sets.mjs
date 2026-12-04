import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {realpathSync} from 'node:fs';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {originSlug,rawBlobs,snapshot} from '../../packages/core/snapshot.mjs';
import {run} from '../../packages/visual/cli.mjs';

const [primal,veilward] = process.argv.slice(2);
if (!primal || !veilward || process.argv.length !== 4)
  throw Error('Usage: node examples/visual/benchmark-frame-sets.mjs <Primal-Knight repo> <Vielward repo>');
const examples = [
  {root:primal,repository:'hdog960/Primal-Knight',revision:'684f4233d98ee829006303b6f071daa9c82d3583',
    name:'primal-menu',sourceRoot:'assets/menu'},
  {root:veilward,repository:'hdog960/Vielward',revision:'e9fb2f03c6f34c4202e555e7ed0346f84113dd20',
    name:'veilward-wanderer',sourceRoot:'assets'}
];

async function products(root,path='') {
  const children = (await readdir(join(root,path),{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const files = [];
  for (const child of children) {
    const name = path ? path+'/'+child.name : child.name;
    if (child.isDirectory()) files.push(...await products(root,name));
    else files.push([name,createHash('sha256').update(await readFile(join(root,name))).digest('hex')]);
  }
  return files;
}

function scalarValues(value) {
  if (value && typeof value === 'object') return Object.values(value).reduce((count,item)=>count+scalarValues(item),0);
  return 1;
}

async function benchmark(example) {
  const snap = snapshot(realpathSync(example.root));
  assert.equal(snap.sha,example.revision);
  assert.equal(originSlug(snap.root)?.toLowerCase(),example.repository.toLowerCase());
  const manifest = suffix=>fileURLToPath(new URL('./'+example.name+suffix+'.json',import.meta.url));
  const paths = [manifest(''),manifest('-frame-sets')];
  const [explicit,compact] = await Promise.all(paths.map(async path=>JSON.parse(await readFile(path,'utf8'))));
  const names = [...new Set(explicit.frames.map(frame=>example.sourceRoot+'/'+frame.source))];
  const inputs = rawBlobs(snap,names);
  assert.equal(inputs.size,names.length);
  const scratch = await mkdtemp(join(tmpdir(),'foundry-visual-benchmark-'));
  const assets = join(scratch,'input');
  const durations = [[],[]];
  let reference, summary;
  try {
    for (const [path,bytes] of inputs) {
      const target = join(assets,path.slice(example.sourceRoot.length+1));
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,bytes);
    }
    for (const pair of [[0,1],[1,0],[0,1],[1,0]]) {
      for (const type of pair) {
        const output = join(scratch,type+'-'+durations[type].length);
        const start = performance.now();
        const report = await run(['build',assets,paths[type],output]);
        durations[type].push(Math.round(performance.now()-start));
        const checksums = await products(output);
        reference ??= checksums;
        summary ??= report;
        assert.deepEqual(checksums,reference);
        assert.deepEqual(report,summary);
      }
    }
    return {style:example.name,repository:example.repository,revision:snap.sha,
      inputBlobs:Object.fromEntries(names.map(name=>[name,snap.files.get(name).hash])),
      explicit:{manifestScalarValues:scalarValues(explicit),buildWallMs:durations[0]},
      compact:{manifestScalarValues:scalarValues(compact),buildWallMs:durations[1]},
      reductionPercent:Math.round(100*(1-scalarValues(compact)/scalarValues(explicit))),
      byteIdenticalOutputFiles:reference.length,result:summary};
  } finally {
    await rm(scratch,{recursive:true,force:true});
  }
}

const results = [];
for (const example of examples) results.push(await benchmark(example));
console.log(JSON.stringify({formatVersion:1,pass:true,measurement:'Scalar JSON values per authored manifest. Includes frame IDs, paths, numbers and preview instructions. Build wall times are recorded for both variants.',results},null,2));
