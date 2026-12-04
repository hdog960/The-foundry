import {readFile, stat} from 'node:fs/promises';
import {realpathSync} from 'node:fs';
import {snapshot} from '../core/snapshot.mjs';
import {authorBatch} from './catalog.mjs';
import {inspectDialogue} from './dialogue.mjs';
import {qualifyRunegraveRooms} from './runegrave-authoring.mjs';

async function readJson(path) {
  const info = await stat(path);
  if (!info.isFile() || info.size > 16 * 1024 * 1024) throw Error('Expected a JSON file under 16 MiB.');
  return JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
}

export async function run(args) {
  const [action,input,batchPath] = args;
  if (action === 'dialogue' && input && args.length <= 3)
    return inspectDialogue(await readJson(input),batchPath ? await readJson(batchPath) : undefined);
  if (!input || !batchPath || args.length !== 3 || !['author','qualify-runegrave'].includes(action))
    throw Error('Use content author, content dialogue or content qualify-runegrave. Run foundry help.');
  const batch = await readJson(batchPath);
  if (action === 'author') return authorBatch(await readJson(input),batch);
  return qualifyRunegraveRooms(snapshot(realpathSync(input)),batch);
}
