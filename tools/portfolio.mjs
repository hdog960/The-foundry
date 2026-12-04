// Writes JSON to stdout. Each expected repo is a separate local clone.
import fs from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { snapshot, originSlug } from '../packages/core/snapshot.mjs';
import { loadAdapter,readJSON } from '../packages/core/adapter.mjs';
import { audit,context } from '../packages/intelligence/index.mjs';
import { diagnose } from '../packages/diagnostics/static.mjs';
const dir = fileURLToPath(new URL('../adapters/',import.meta.url));
const recover = readJSON(join(dir,'recovery-catalog.json'));
if (process.argv.length !== 3) throw Error('Usage: node tools/portfolio.mjs <parent-of-local-clones>');
const projects = [];
for (const id of Object.keys(recover)) {
  const file = join(dir,id+'.json'), slug = readJSON(file).repository;
  const snap = snapshot(join(process.argv[2],slug.split('/')[1]));
  if (originSlug(snap.root)?.toLowerCase() !== slug.toLowerCase()) throw Error('Wrong checkout: '+slug);
  const start = performance.now();
  const adapter = loadAdapter(file,snap), index = audit(snap,adapter), pack = context(snap,'simulation',adapter);
  const indexMs = performance.now()-start;
  const recovery = recover[id].tools.map(entry=>{
    const blob = snap.files.get(entry.path);
    if (!blob) throw Error('Stale recovered path '+entry.path);
    return {...entry,gitBlob:blob.hash};
  });
  const scoped = diagnose(snap,'index.html');
  projects.push({id,repository:slug,sha:snap.sha,branch:snap.branch,engine:recover[id].engine,
    files:index.fileCount,excluded:index.excludedEntries,extensions:index.extensions,capabilities:index.capabilities,manifest:index.manifest,
    identicalTools:index.identicalTools,recovery,pageDiagnostics:scoped,
    measurement:{auditAndContextMs:Number(indexMs.toFixed(2)),allPathsJsonBytes:Buffer.byteLength(JSON.stringify([...snap.files.keys()])),contextJsonBytes:Buffer.byteLength(JSON.stringify(pack))}});
}
console.log(JSON.stringify({formatVersion:1,method:'Read-only committed-tree audit, reviewed candidates and entry-page static checks. Size comparison uses compact JSON. Timings exclude cloning and tree enumeration.',projects},null,2));
