import { extname } from 'node:path/posix';
import { blobs,git } from '../core/snapshot.mjs';

export const domains = {
  authority: /(?:^|\/)(?:AGENTS\.md|README\.md|[^/]*(?:authority|protected|policy|locked|creator.instructions)[^/]*\.(?:md|json))$/i,
  continuity: /handoff|checkpoint|build.status|roadmap|defect|release.ledger/i,
  regression: /(?:^|\/)(?:tests?|specs?|__tests__)\//i,
  automation: /browser|playwright|webkit|selenium|puppeteer|mobile.qa/i,
  tooling: /(?:^|\/)(?:scripts?|tools?|perf|benchmarks?)\/|\.py$/i,
  visual: /sprite|atlas|artwork|render|thumbnail|palette|icon|capture|visual/i,
  content: /content|catalog|registry|item|relic|quest|decor|dialogue/i,
  simulation: /simulation|simulat|balance|seed|cohort|combat|procedural|generation|firstSoul/i,
  persistence: /save|migrat|rollback|quarantine|persist|storage/i,
  performance: /(?:^|\/)perf\/|benchmark|profil|frame.budget|latency/i,
  mobile: /mobile|touch|iphone|android|safe.area|device|manifest\.webmanifest|(?:^|\/)sw\.js$/i,
  native: /capacitor|\.xcodeproj\/|build\.gradle|AndroidManifest\.xml/i,
  commerce: /purchase|billing|storekit|entitlement|rewarded.ad|transaction|consent/i,
  ci: /^\.github\/workflows\/[^/]+\.ya?ml$/i,
  deployment: /^\.github\/workflows\/.*(?:deploy|pages|publish|release).*\.ya?ml$/i
};
export function audit(snap, adapter) {
  const paths = [...snap.files.keys()];
  const extensions = {}, capabilities = {};
  for (const p of paths) {
    const ext = extname(p).toLowerCase() || '(none)';
    extensions[ext] = (extensions[ext] ?? 0) + 1;
  }
  for (const [key, pattern] of Object.entries(domains)) {
    const matches = paths.filter(p => pattern.test(p));
    capabilities[key] = {count: matches.length, examples: matches.slice(0, 8), detection:'filename candidates'};
  }
  let manifest = null, manifestStatus = 'absent';
  if (snap.files.has('package.json') && snap.files.get('package.json').size < 1024*1024) {
    try {
      const pkg = JSON.parse(blobs(snap,['package.json']).get('package.json'));
      manifest = {scripts:Object.keys(pkg.scripts ?? {}), dependencies:Object.keys(pkg.dependencies ?? {}), devDependencies:Object.keys(pkg.devDependencies ?? {})};
      manifestStatus = 'indexed';
    } catch {manifestStatus = 'unreadable';}
  }
  const duplicates = new Map();
  for (const [p, {hash}] of snap.files) {
    if (!domains.tooling.test(p) && !domains.regression.test(p)) continue;
    if (!duplicates.has(hash)) duplicates.set(hash, []);
    duplicates.get(hash).push(p);
  }
  return {formatVersion:1, scope:'committed tree', repository:adapter?.repository ?? null, sha:snap.sha, branch:snap.branch,
    fileCount:paths.length, excludedEntries:snap.ignored, extensions, capabilities, manifestStatus, manifest,
    identicalTools:[...duplicates.values()].filter(group => group.length > 1), adapter:adapter ?? null};
}
const contextTopics = {...domains,
  gameplay:/combat|battle|gameplay|scene|controls|movement|progression|(?:^|\/)game(?:[.-]|$)/i,
  debugging:/defect|diagnos|regress|failure|tests?\/|replay|audit/i,
  release:/build|release|deploy|ledger|changelog|workflows\/|qualification|acceptance/i
};
export function context(snap, topic, adapter, limit = 24, {includeRecent=false}={}) {
  if (!Object.hasOwn(contextTopics,topic)) throw Error('Unknown context topic. Choose '+Object.keys(contextTopics).join(', '));
  const paths = [...snap.files.keys()];
  const authority = adapter?.authority ?? paths.filter(p => domains.authority.test(p)).slice(0,6);
  const curated = {content:'contentRegistries', simulation:'simulationHooks',persistence:'saveFixtures',visual:'assets',
    gameplay:'entrypoints',release:'authority'}[topic];
  const selected = new Set([...(curated ? adapter?.[curated] ?? [] : []), ...paths.filter(p => contextTopics[topic].test(p))]);
  const ranked = [...selected].sort((a,b) => Number(Boolean(adapter?.[curated]?.includes(b))) - Number(Boolean(adapter?.[curated]?.includes(a))) || a.length-b.length || a.localeCompare(b,'en'));
  let recentChanges;
  if (includeRecent) {
    const amended = git(snap.root,['diff-tree','--root','-m','--no-commit-id','--name-only','-r','-z',snap.sha])
      .toString().split('\0').filter(p=>snap.files.has(p) && selected.has(p));
    recentChanges = [...new Set(amended)].slice(0,limit);
  }
  return {formatVersion:1, repository:adapter?.repository ?? null, sha:snap.sha, topic, authority,recentChanges,
    protectedSystems:adapter?.protectedSystems ?? [],
    entrypoints:adapter?.entrypoints ?? [], files:ranked.slice(0,limit), omitted:Math.max(0, ranked.length-limit),
    commands:adapter?.commands ?? {}, interpretation:'Paths and declared commands are review leads. Read authority documents before executing project tools.'};
}
