import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { foldFarerSnapshot } from './foldfarer.mjs';
import { nativeToolchain, prepareFoldFarer, verifyShell } from './native.mjs';

const commands = [
  'mobile doctor',
  'mobile audit-foldfarer <repo> --browser <chromium> [--profile <name>] [--screenshot <new-png>]',
  'mobile offline-foldfarer <repo> --browser <chromium>',
  'mobile prepare-foldfarer <repo> --output <new-directory> --app-id <reverse-dns> --app-name <name>',
  'mobile verify-shell <staging-directory> [--platform android|ios]',
];

export async function run(args) {
  const [action,...rest] = args;
  if (!action || action === 'help' || action === '--help') {
    const { profiles } = await import('./layout.mjs');
    return {commands,profiles:Object.keys(profiles)};
  }
  if (action === 'doctor' && rest.length === 0) return nativeToolchain();
  if (action === 'verify-shell') {
    const {positionals,values} = parseArgs({args:rest,allowPositionals:true,options:{platform:{type:'string'}}});
    if (positionals.length !== 1) throw Error('Supply one native staging directory.');
    return verifyShell(positionals[0],values.platform);
  }
  const options = action === 'audit-foldfarer' ? ['browser','profile','screenshot'] :
    action === 'offline-foldfarer' ? ['browser'] :
    action === 'prepare-foldfarer' ? ['output','app-id','app-name'] : null;
  if (!options) throw Error('Unknown mobile action. Run mobile help.');
  const {positionals,values} = parseArgs({args:rest,allowPositionals:true,
    options:Object.fromEntries(options.map(name=>[name,{type:'string'}]))});
  if (positionals.length !== 1) throw Error('Supply one reviewed game checkout.');
  const snap = foldFarerSnapshot(positionals[0]);
  if (action === 'offline-foldfarer') {
    if (!values.browser) throw Error('Supply the trusted Chromium executable with --browser.');
    const { auditFoldFarerOffline } = await import('./offline.mjs');
    return auditFoldFarerOffline(snap,resolve(values.browser));
  }
  if (action === 'prepare-foldfarer') {
    if (!values.output || !values['app-id'] || !values['app-name']) throw Error('Supply --output, --app-id and --app-name.');
    return prepareFoldFarer(snap,{output:values.output,appId:values['app-id'],appName:values['app-name']});
  }
  const { profiles,auditFoldFarer } = await import('./layout.mjs');
  if (!values.browser || (values.profile && !Object.hasOwn(profiles,values.profile)) || (values.screenshot && !values.profile))
    throw Error('Supply --browser, a recognized optional profile, and --profile when capturing a screenshot.');
  const selected = values.profile ? [values.profile] : Object.keys(profiles);
  return auditFoldFarer(snap,resolve(values.browser),selected,values.screenshot);
}
