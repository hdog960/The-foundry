import Ajv from 'ajv';

const safeField = value => typeof value === 'string' &&
  /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(value) && !['constructor','prototype'].includes(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value,key) => record(value) && Object.hasOwn(value,key);
const unique = values => new Set(values).size === values.length;
const requireProfile = (condition, message) => { if (!condition) throw Error('Invalid save profile: '+message); };

function safePath(path) {
  return Array.isArray(path) && path.length > 0 && path.length <= 12 && path.every(safeField);
}

export function getField(value,path) {
  for (const key of path) {
    if (!own(value,key)) return undefined;
    value = value[key];
  }
  return value;
}

export function compileProfile(input) {
  requireProfile(record(input) && input.profileVersion === 1 &&
    typeof input.namespace === 'string' && /^[a-z][a-z0-9.-]{0,100}$/.test(input.namespace),
    'expected profileVersion 1 and a valid namespace.');
  const { namespace, namespaceField, versionField, currentVersion, versions } = input;
  requireProfile(safeField(versionField) &&
    (namespaceField === undefined || (safeField(namespaceField) && namespaceField !== versionField)),
    'version and namespace fields must be distinct safe object keys.');
  requireProfile(Number.isSafeInteger(currentVersion) && currentVersion >= 1 &&
    record(versions) && Object.keys(versions).length <= 16, 'expected a bounded version map.');

  const profiles = new Map();
  for (const [name, definition] of Object.entries(versions)) {
    const version = Number(name);
    requireProfile(Number.isSafeInteger(version) && version >= 1 && version <= currentVersion &&
      name === String(version) && record(definition) && record(definition.schema), 'invalid version definition.');
    let validate;
    try { validate = new Ajv({strict:true,allErrors:false,logger:false}).compile(definition.schema); }
    catch { throw Error('Invalid save profile: schema could not be compiled for version '+version+'.'); }

    const identifiers = definition.identifiers ?? [];
    requireProfile(Array.isArray(identifiers) && identifiers.length <= 24 &&
      identifiers.every(item=>record(item) && safePath(item.path) &&
        (item.key === null || safeField(item.key))), 'invalid identifier list.');
    const step = definition.next;
    if (version === currentVersion) requireProfile(step === undefined,'current version cannot have an outgoing migration.');
    else {
      requireProfile(record(step) && Number.isSafeInteger(step.to) && step.to > version && step.to <= currentVersion &&
        Object.hasOwn(versions, String(step.to)), 'older versions need a forward migration to a declared version.');
      const { rename = [], defaults = {}, preserve } = step;
      const mutableField = k=>safeField(k) && k!==versionField && k!==namespaceField;
      const validTransfer = item=>record(item) && mutableField(item.from) && mutableField(item.to) && item.from!==item.to;
      requireProfile(Array.isArray(rename) && rename.length <= 32 && rename.every(validTransfer) &&
        unique(rename.flatMap(({from,to})=>[from,to])) && record(defaults) &&
        Object.keys(defaults).length <= 32 && Object.keys(defaults).every(mutableField) &&
        !rename.some(({from,to})=>Object.hasOwn(defaults,from)||Object.hasOwn(defaults,to)),
        'rename and default fields must be distinct safe keys.');
      requireProfile(Array.isArray(preserve) && preserve.length >= 1 && preserve.length <= 32 &&
        preserve.every(item=>record(item) && safePath(item.from) && safePath(item.to)),
        'migration requires explicit progression-preservation paths.');
    }
    profiles.set(version,{validate,identifiers,next:step});
  }
  requireProfile(profiles.has(currentVersion),'current version schema is missing.');
  return {namespace,namespaceField,versionField,currentVersion,versions:profiles};
}
