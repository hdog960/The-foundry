import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { realpathSync } from 'node:fs';


export function git(root, args, input) {
  const result = spawnSync('git', ['--no-optional-locks', '--no-lazy-fetch', '--no-replace-objects', '-c', 'core.fsmonitor=false', '-C', resolve(root), ...args], {
    input, timeout: 20000, maxBuffer: 32 * 1024 * 1024, windowsHide: true,
    env: { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key))),
      GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:'/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ALLOW_PROTOCOL: '' }
  });
  if (result.status !== 0) throw Error('Local Git operation failed: ' + args[0] + '. Use a complete, readable checkout with Git 2.48 or newer.');
  return result.stdout;
}
export function snapshot(root) {
  const top = git(root,['rev-parse','--show-toplevel']).toString().trim();
  if (realpathSync.native(root) !== realpathSync.native(top)) throw Error('Specify the repository root.');
  const sha = git(root, ['rev-parse', '--verify', 'HEAD^{commit}']).toString().trim();
  const branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).toString().trim();
  const tree = git(root, ['ls-tree', '-rlz', '--full-tree', sha]).toString().split('\0').filter(Boolean);
  const files = new Map();
  let ignored = 0;
  for (const line of tree) {
    const tab = line.indexOf('\t');
    const [mode, type, hash, length] = line.slice(0, tab).trim().split(/\s+/);
    const name = line.slice(tab + 1);
    const unsafe = /[\\:\x00-\x1f\x7f]/.test(name) || name.split('/').some(p =>
      !p || p === '.' || p === '..' || p.toLowerCase() === '.git' || /[ .]$/.test(p) || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p));
    if (type !== 'blob' || !['100644','100755'].includes(mode) || unsafe ||
        /(?:^|\/)(?:node_modules|\.env(?:\..*)?|\.npmrc|\.netrc|id_rsa|secrets?|credentials)(?:\/|$)|\.(?:key|pem|p12|keystore)$/i.test(name)) { ignored++; continue; }
    files.set(name, { mode, hash, size: Number(length) });
  }
  if (files.size > 120000) throw Error('Tree exceeds supported file limit.');
  if (git(root,['rev-parse','--verify','HEAD^{commit}']).toString().trim() !== sha ||
      git(root,['rev-parse','--abbrev-ref','HEAD']).toString().trim() !== branch) throw Error('Repository changed during snapshot. Retry.');
  return { root, sha, branch, files, ignored };
}
// Only tree-derived object IDs reach cat-file. A path never becomes a filesystem read.
export function rawBlobs(snap, names, limit = 24 * 1024 * 1024) {
  const result = new Map(), ids = new Map();
  let total = 0;
  for (const name of names) {
    const entry = snap.files.get(name);
    if (!entry) continue;
    if (!ids.has(entry.hash)) { ids.set(entry.hash, []); total += entry.size; }
    ids.get(entry.hash).push(name);
  }
  if (total > limit) throw Error('Selected source exceeds byte budget. Narrow the scope.');
  if (!ids.size) return result;
  const data = git(snap.root, ['cat-file', '--batch'], [...ids.keys()].join('\n') + '\n');
  let offset = 0;
  for (const [id, paths] of ids) {
    const newline = data.indexOf(10, offset);
    const [hash, type, size] = data.toString('ascii', offset, newline).split(' ');
    if (id !== hash || type !== 'blob' || Number(size) !== snap.files.get(paths[0]).size) throw Error('Incomplete snapshot.');
    const source = data.subarray(newline + 1, newline + 1 + Number(size));
    for (const name of paths) result.set(name, source);
    offset = newline + Number(size) + 2;
  }
  return result;
}

export function blobs(snap, names, limit) {
  return new Map([...rawBlobs(snap, names, limit)].map(([name, value]) => [name, value.toString('utf8')]));
}
export function originSlug(root) {
  let url;
  try { url = git(root, ['config','--local','--get','remote.origin.url']).toString().trim(); } catch { return null; }
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(url);
  return match?.[1] ?? null;
}
