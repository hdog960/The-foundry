import { originSlug } from '../core/snapshot.mjs';
import { foldfarerAct } from './scenarios/foldfarer-act.mjs';

export function packageReplay(snap,report,adapter) {
  const scenario = foldfarerAct;
  if (report?.formatVersion !== 1 || report.scenario !== scenario.id || report.repository !== scenario.repository ||
      originSlug(snap.root)?.toLowerCase() !== scenario.repository.toLowerCase() ||
      !scenario.revisions.includes(snap.sha) || report.revision !== snap.sha ||
      !scenario.files.every(file=>snap.files.has(file) && report.inputBlobs?.[file] === snap.files.get(file).hash))
    throw Error('Replay evidence does not match the selected scenario and committed game snapshot.');
  if (typeof report.pass !== 'boolean' || !Number.isSafeInteger(report.runtimeErrors) || report.runtimeErrors < 0 ||
      typeof report.expected !== 'string' || typeof report.actual !== 'string' || !Array.isArray(report.actions) ||
      !report.actions.every(step=>typeof step?.action === 'string' && /^[a-z-]{1,70}$/.test(step.action)) ||
      report.setupError || report.pass !== (report.actual === report.expected && report.runtimeErrors === 0 && !report.rejectedPromises))
    throw Error('Replay evidence is incomplete or has an inconsistent result.');
  const { pass,expected,actual,browser,runtimeErrors,screenshotSha256 } = report;
  return {formatVersion:1, repository:report.repository, revision:snap.sha, scenario:scenario.id,
    authority:adapter?.authority ?? ['docs/04-PROTECTED-SYSTEMS.md'],
    protectedSystems:adapter?.protectedSystems ?? ['FoldFarer save, touch and offline contracts'],
    knownDefect:'D-01', reviewedRevisions:{before:scenario.revisions[0],repair:scenario.revisions[1]},
    source:['game.js','styles.css','index.html'], expected,actual,pass,browser,runtimeErrors,screenshotSha256,
    steps:report.actions.slice(0,12).map(step=>step.action),
    reproduce:'node bin/foundry.mjs replay <game-worktree> --scenario '+scenario.id+' --browser <chromium>'
  };
}
