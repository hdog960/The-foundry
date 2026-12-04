import fs from 'node:fs';
import Ajv from 'ajv';
import { originSlug } from './snapshot.mjs';
const schema = JSON.parse(fs.readFileSync(new URL('../../schemas/adapter.v1.json', import.meta.url)));
const validate = new Ajv().compile(schema);
export function readJSON(path) {
  if (!fs.statSync(path).isFile() || fs.statSync(path).size > 1024 * 1024) throw Error('Expected a JSON file under 1 MiB.');
  const text = fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  try { return JSON.parse(text); } catch { throw Error('Invalid JSON document.'); }
}
export function loadAdapter(path, snap) {
  const adapter = readJSON(path);
  if (!validate(adapter)) throw Error('Invalid adapter: ' + validate.errors.map(e => e.instancePath + ' ' + e.message).join(', '));
  const slug = originSlug(snap.root);
  if (!slug || slug.toLowerCase() !== adapter.repository.toLowerCase()) throw Error('Adapter repository mismatch or unsupported origin.');
  const directories = new Set([...snap.files.keys()].flatMap(p => p.split('/').slice(0,-1).map((_,i) => p.split('/').slice(0,i+1).join('/'))));
  for (const field of ['source','assets','entrypoints','contentRegistries','saveFixtures','simulationHooks','authority']) {
    for (const name of adapter[field]) {
      if (!(snap.files.has(name) || (['source','assets'].includes(field) && directories.has(name)))) throw Error('Adapter path missing from snapshot: ' + field + ' / ' + name);
    }
  }
  return adapter;
}
