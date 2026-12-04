import { createHash, randomUUID } from 'node:crypto';
import { lstat, open, link, unlink } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { getField } from './profile.mjs';

export const saveLimit = 8*1024*1024;
const sha256 = bytes=>createHash('sha256').update(bytes).digest('hex');

function validateSave(profile, save) {
  function invalid(code, version = null) { return {code,version}; }
  if (save === null || typeof save !== 'object' || Array.isArray(save)) return invalid('invalid-object');
  if (profile.namespaceField && getField(save,[profile.namespaceField]) !== profile.namespace) return invalid('namespace-mismatch');
  const version = getField(save,[profile.versionField]);
  if (!Number.isSafeInteger(version)) return invalid('missing-or-invalid-version');
  const spec = profile.versions.get(version);
  if (!spec) return invalid('unsupported-version',version);
  const pending = [[save,0]];
  let nodes = 1;
  while (pending.length) {
    const [item,depth] = pending.pop();
    if (typeof item === 'number' && !Number.isFinite(item)) return invalid('non-finite-number',version);
    if (item && typeof item === 'object') {
      if (depth >= 128) return invalid('save-complexity-limit',version);
      for (const key of Object.keys(item)) {
        if (++nodes > 250000) return invalid('save-complexity-limit',version);
        pending.push([item[key],depth+1]);
      }
    }
  }
  try {
    if (!spec.validate(save)) {
      return {...invalid('schema',version),keyword:spec.validate.errors[0].keyword};
    }
  } catch (error) {
    if (error instanceof RangeError) return invalid('schema-traversal-limit',version);
    throw error;
  }
  for (const rule of spec.identifiers) {
    const entries = getField(save,rule.path);
    if (!Array.isArray(entries)) return invalid('missing-identifier-collection',version);
    const ids = new Set();
    for (const item of entries) {
      const id = rule.key === null ? item : getField(item,[rule.key]);
      if (!(typeof id === 'string' && id.length || Number.isSafeInteger(id))) return invalid('invalid-identifier',version);
      if (ids.has(id)) return invalid('duplicate-identifier',version);
      ids.add(id);
    }
  }
  return {code:null,version};
}

function details(profile, bytes, problem) {
  return {formatVersion:1,namespace:profile.namespace,pass:!problem.code,currentVersion:profile.currentVersion,
    namespaceVerifiedFromSaveBytes:Boolean(profile.namespaceField && problem.code === null),
    version:problem.version ?? null,code:problem.code,keyword:problem.keyword,bytes:bytes.length,sha256:sha256(bytes)};
}

export function inspectBytes(profile, bytes) {
  if (bytes.length > saveLimit) return {report:details(profile,bytes,{code:'save-too-large'})};
  let save;
  try {
    save = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  } catch {
    return {report:details(profile,bytes,{code:'invalid-json'})};
  }
  const report = details(profile,bytes,validateSave(profile,save));
  return {report,save:report.pass ? save : undefined};
}

export async function readSave(path) {
  let handle;
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink()) return {code:'unsupported-file'};
    if (info.size > saveLimit) return {code:'save-too-large',bytes:info.size};
    handle = await open(path,'r');
    const before = await handle.stat();
    if (!before.isFile()) return {code:'unsupported-file'};
    if (before.size > saveLimit) return {code:'save-too-large',bytes:before.size};
    const contents = Buffer.alloc(before.size+1);
    let length = 0;
    while(length < contents.length) {
      const {bytesRead} = await handle.read(contents,length,contents.length-length,length);
      if (!bytesRead) break;
      length += bytesRead;
    }
    const after = await handle.stat();
    if (length !== before.size || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs)
      return {code:'file-changed-during-read'};
    return {contents:contents.subarray(0,length)};
  } catch (error) {
    if (error.code === 'ENOENT') return {code:'missing-file'};
    if (['EACCES','EPERM','EISDIR'].includes(error.code)) return {code:'unreadable-file'};
    throw error;
  } finally { await handle?.close(); }
}

export async function inspectFile(profile,path) {
  const {contents,code,bytes} = await readSave(path);
  if (contents) return {...inspectBytes(profile,contents),contents};
  return {report:{formatVersion:1,namespace:profile.namespace,pass:false,currentVersion:profile.currentVersion,
    version:null,code,bytes:bytes ?? null}};
}

export function migrateBytes(profile, contents) {
  const initial = inspectBytes(profile,contents);
  const source = initial.report;
  if (!source.pass) return {report:{...source,steps:[]}};
  const steps = [];
  const failed = code=>({report:{...source,pass:false,code,steps}});
  let save = initial.save;
  let version = source.version;
  while (version !== profile.currentVersion) {
    const step = profile.versions.get(version).next;
    const next = {...save};
    for (const {from,to} of step.rename ?? []) {
      if (!Object.hasOwn(save,from) || Object.hasOwn(save,to)) return failed('rename-precondition');
      next[to] = save[from];
      delete next[from];
    }
    for (const [key,value] of Object.entries(step.defaults ?? {})) {
      if (!Object.hasOwn(next,key)) next[key] = value;
    }
    next[profile.versionField] = step.to;
    for (const check of step.preserve) {
      const before = getField(save,check.from);
      if (before === undefined || !isDeepStrictEqual(before,getField(next,check.to)))
        return failed('progression-changed');
    }
    const check = validateSave(profile,next);
    if (check.code) return failed('migration-output-'+check.code);
    steps.push({from:version,to:step.to,progressionChecks:step.preserve.length});
    save = next;
    version = step.to;
  }
  const output = steps.length ? Buffer.from(JSON.stringify(save)+'\n') : contents;
  if (output.length > saveLimit) return failed('migration-output-too-large');
  return {report:{...source,steps,toVersion:version,outputBytes:output.length,outputSha256:sha256(output)},output};
}

// Publish a fully flushed same-directory inode at a new name. Atomic publication
// needs hard links. Let unsupported filesystems fail without writing the destination.
export async function publishNewFile(target,contents,{beforePublish}={}) {
  target = resolve(target);
  const staging = join(dirname(target),'.'+basename(target)+'.foundry-'+randomUUID()+'.tmp');
  const handle = await open(staging,'wx',0o600);
  let published = false;
  let cleanupPending = false;
  try {
    try { await handle.writeFile(contents); await handle.sync(); }
    finally { await handle.close(); }
    if (beforePublish) await beforePublish();
    await link(staging,target);
    published = true;
  } finally {
    try { await unlink(staging); }
    catch (error) { cleanupPending = error.code !== 'ENOENT'; }
  }
  return {published,cleanupPending};
}

export async function recoverCopies(profile,primary,backups,outputPath) {
  const reports = [];
  for (const [index,path] of [primary,...backups].entries()) {
    const candidate = await inspectFile(profile,path);
    const migrated = candidate.contents ? migrateBytes(profile,candidate.contents) : candidate;
    reports.push({index,...migrated.report});
    if (migrated.report.pass) {
      const publication = await publishNewFile(outputPath,migrated.output);
      return {formatVersion:1,namespace:profile.namespace,pass:true,selected:index,reports,...publication};
    }
  }
  return {formatVersion:1,namespace:profile.namespace,pass:false,selected:null,reports,published:false,code:'no-valid-copy'};
}
