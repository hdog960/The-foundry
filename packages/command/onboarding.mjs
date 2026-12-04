import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadAdapter, readJSON } from '../core/adapter.mjs';
import { originSlug } from '../core/snapshot.mjs';
import { diagnose } from '../diagnostics/static.mjs';
import { audit, context } from '../intelligence/index.mjs';

const moduleSignals = {
  visual:['visual'], content:['content'], simulation:['simulation'], persistence:['persistence'],
  mobile:['mobile','native'], commerce:['commerce']
};

export function onboardGame(home,snap,{topic='authority',adapter:adapterPath}={}) {
  const repository = originSlug(snap.root);
  const name = repository?.split('/')[1];
  const key = name?.toLowerCase();
  const bundledPath = key && join(home,'adapters',`${key}.json`);
  const known = bundledPath && existsSync(bundledPath) &&
    readJSON(bundledPath).repository?.toLowerCase() === repository.toLowerCase();
  let adapter = adapterPath ? loadAdapter(adapterPath,snap) : null;
  let adapterStatus = adapter ? 'provided' : repository ? 'draft' : 'unsupported-origin';
  if (!adapter && known) {
    try {
      adapter = loadAdapter(bundledPath,snap);
      adapterStatus = 'bundled';
    } catch (error) {
      if (!error.message.startsWith('Adapter path missing from snapshot:')) throw error;
      adapterStatus = 'bundled-needs-review';
    }
  }
  const inventory = audit(snap,adapter);
  const reading = context(snap,topic,adapter);
  if (!adapter && repository) {
    const paths = [...snap.files.keys()];
    const hasDirectory = name => paths.some(file=>file.startsWith(`${name}/`));
    const id = `game-${key.replace(/[^a-z0-9-]+/g,'-')}`.slice(0,81);
    adapter = {
      schemaVersion:1,id,name:name.slice(0,240),repository,
      source:['src','js','scripts'].filter(hasDirectory),assets:['assets','art'].filter(hasDirectory),
      entrypoints:['index.html'].filter(path=>snap.files.has(path)),contentRegistries:[],saveFixtures:[],simulationHooks:[],
      authority:inventory.capabilities.authority.examples.filter(file=>file.length<=300),protectedSystems:[],
      commands:{build:[],test:[]},devices:[],performance:{},
      permissions:{discovery:'read-only',executeProjectCommands:false,commerce:'disabled'}
    };
  }
  let baseline;
  try {
    baseline = diagnose(snap);
  } catch (error) {
    if (error.message !== 'No supported files in selected scope.') throw error;
    baseline = {sha:snap.sha,scope:'static diagnostics',status:'no-supported-source'};
  }
  const recovered = readJSON(join(home,'adapters','recovery-catalog.json'));
  const reuse = known && Object.hasOwn(recovered,key) ?
    recovered[key].tools.filter(tool=>snap.files.has(tool.path)) : [];
  return {formatVersion:1,scope:'read-only development onboarding',repository,sha:snap.sha,adapterStatus,adapter,
    audit:inventory,context:reading,baseline,recoveredTools:reuse,
    recommendedModules:['diagnostics',...Object.keys(moduleSignals).filter(name=>
      moduleSignals[name].some(signal=>inventory.capabilities[signal].count>0))],
    recommendations:'Review authority files, candidate paths and fixture support before adopting a module.'};
}
