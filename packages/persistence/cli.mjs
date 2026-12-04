import { readJSON } from '../core/adapter.mjs';
import { resolve } from 'node:path';
import { compileProfile } from './profile.mjs';
import { inspectFile, migrateBytes, publishNewFile, recoverCopies } from './guardian.mjs';

const commands = {
  inspect:'inspect <profile.json> <save.json>',
  migrate:'migrate <profile.json> <save.json> [new-output.json]',
  recover:'recover <profile.json> <new-output.json> <primary> [newest-backup ...]',
  'verify-bit-bazaar':'verify-bit-bazaar <game-repo>',
  'verify-bit-bazaar-browser':'verify-bit-bazaar-browser <game-repo> --browser <chromium>',
};

export async function run(args) {
  const [action,...values]=args;
  if (!action || ((action==='help' || action==='--help') && !values.length)) return {commands:Object.values(commands)};
  if (action==='verify-bit-bazaar' && values.length===1) {
    const { verifyBitBazaar } = await import('./bit-bazaar.mjs');
    return verifyBitBazaar(values[0]);
  }
  if (action==='verify-bit-bazaar-browser' && values.length===3 && values[1]==='--browser' && values[2]) {
    const { verifyBitBazaarBrowser } = await import('./bit-bazaar-browser.mjs');
    return verifyBitBazaarBrowser(values[0],resolve(values[2]));
  }
  const normal=action==='inspect'&&values.length===2 || action==='migrate'&&(values.length===2||values.length===3);
  if (!normal && !(action==='recover'&&values.length>=3&&values.length<=35)) throw Error('Use saves help for command arguments.');
  const [profilePath,input,third,...more]=values;
  const profile=compileProfile(readJSON(profilePath));
  if (action==='recover') return recoverCopies(profile,third,more,input);
  const inspected=await inspectFile(profile,input);
  if (action==='inspect' || !inspected.report.pass) return inspected.report;
  const migration=migrateBytes(profile,inspected.contents);
  const publication = migration.report.pass && third ? await publishNewFile(third,migration.output) : {published:false};
  return {...migration.report,...publication};
}
