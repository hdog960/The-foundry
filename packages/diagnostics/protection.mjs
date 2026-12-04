// Accept the existing Veilward lockedAssets manifest as a read-only input.
export function protectedAssets(snap, manifest) {
  if (!Array.isArray(manifest.lockedAssets) || !manifest.lockedAssets.length || manifest.lockedAssets.length > 10000) throw Error('Expected a nonempty lockedAssets manifest.');
  const seen = new Set(), results = [];
  for (const entry of manifest.lockedAssets) {
    const name = entry?.path;
    if (typeof name !== 'string' || !name || /[\x00-\x1f\\:]/.test(name) || name.split('/').some(s=>!s || s==='.' || s==='..') || seen.has(name) || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(entry.gitBlobSHA)) throw Error('Invalid or duplicate protected asset.');
    seen.add(name);
    const actual = snap.files.get(name)?.hash ?? null;
    results.push({path:name,expected:entry.gitBlobSHA,actual,status:actual === entry.gitBlobSHA?'matches':actual?'changed':'missing'});
  }
  return {formatVersion:1,sha:snap.sha,pass:results.every(r=>r.status==='matches'),results};
}
