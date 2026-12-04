import { lstatSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { git, originSlug, snapshot } from '../core/snapshot.mjs';

const fields = ['assignment','completed','remaining','tests','evidence','defects','blockers','next','verify','rollback'];
export function mission(input) {
  if (!input || typeof input !== 'object' || typeof input.owner !== 'string' || !/^[\w.-]{1,80}$/.test(input.owner)) throw Error('Mission requires an owner identifier.');
  if (Object.keys(input).some(k => ![...fields,'owner'].includes(k))) throw Error('Unknown mission field.');
  for (const key of fields) {
    if (!Array.isArray(input[key]) || input[key].length > 100 || input[key].some(v => typeof v !== 'string' || !v.trim() || v.length > 1000)) throw Error('Invalid mission field: '+key);
    if (['assignment','next','verify','rollback'].includes(key) && !input[key].length) throw Error('Empty mission field: '+key);
  }
  return input;
}
export function checkpoint(snap, input) {
  const repository = originSlug(snap.root);
  if (!repository || snap.branch === 'HEAD') throw Error('Checkpoint needs a named branch and a credential-free GitHub origin.');
  const changed = git(snap.root,['diff-tree','--root','-m','--no-renames','--no-commit-id','--name-only','-r','-z',snap.sha]).toString().split('\0').filter(Boolean);
  return {formatVersion:1,repository,branch:snap.branch,sha:snap.sha,scope:'committed snapshot',changedFiles:[...new Set(changed)].sort(),mission:mission(input)};
}
function blobHash(buf,length) {
  return createHash(length === 64 ? 'sha256' : 'sha1').update('blob '+buf.length+'\0').update(buf).digest('hex');
}
// Resume requires an ordinary full checkout. Fail closed for submodules, links,
// custom filters, sparse trees and giant blobs. No project clean filter runs.
export function cleanCheckout(snap) {
  if (snap.ignored) return false;
  if (git(snap.root,['ls-files','--others','--exclude-standard','-z']).length) return false;
  const index = git(snap.root,['ls-files','--stage','-z']).toString().split('\0').filter(Boolean);
  if (index.length !== snap.files.size) return false;
  const dirs = new Set();
  for (const line of index) {
    const tab = line.indexOf('\t'), name = line.slice(tab+1);
    const [mode,hash,stage] = line.slice(0,tab).split(' ');
    const entry = snap.files.get(name);
    if (!entry || entry.hash !== hash || entry.mode !== mode || stage !== '0' || entry.size > 32*1024*1024) return false;
    let dir = snap.root;
    for (const segment of name.split('/').slice(0,-1)) {
      dir = join(dir,segment);
      if (!dirs.has(dir) && !lstatSync(dir).isDirectory()) return false;
      dirs.add(dir);
    }
    const target = join(snap.root,name);
    const stat = lstatSync(target,{throwIfNoEntry:false});
    if (!stat?.isFile() || stat.size > 2*entry.size || (process.platform !== 'win32' && Boolean(stat.mode & 0o100) !== (mode === '100755'))) return false;
    const bytes = readFileSync(target);
    if (blobHash(bytes,hash.length) !== hash) return false;
  }
  return true;
}
export async function resume(snap, record, owner, lookup = publicHead) {
  if (record.formatVersion !== 1 || !record.repository || record.repository !== originSlug(snap.root) || record.branch !== snap.branch || record.sha !== snap.sha)
    throw Error('Checkpoint repository, branch or commit mismatch.');
  mission(record.mission);
  if (record.mission.owner !== owner) throw Error('Assignment owner mismatch.');
  if (!cleanCheckout(snap)) throw Error('A clean full checkout is required to resume.');
  if (await lookup(record.repository, record.branch) !== snap.sha) throw Error('Remote branch has moved.');
  const after = snapshot(snap.root);
  if (after.sha !== snap.sha || after.branch !== snap.branch || originSlug(snap.root) !== record.repository || !cleanCheckout(after)) throw Error('Checkout changed during remote verification.');
  return {verified:true,repository:record.repository,branch:snap.branch,sha:snap.sha,owner,next:record.mission.next,verify:record.mission.verify};
}
async function publicHead(slug, branch) {
  const url = 'https://api.github.com/repos/'+slug+'/git/ref/heads/'+branch.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'The-Foundry-resume'}});
  if (!response.ok) throw Error('Remote verification unavailable (GitHub HTTP '+response.status+').');
  const ref = await response.json();
  if (ref.ref !== 'refs/heads/'+branch || ref.object?.type !== 'commit') throw Error('Unexpected remote reference.');
  return ref.object.sha;
}
