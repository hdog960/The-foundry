import {execFile} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile,readFile,copyFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import ts from 'typescript';
import {rawBlobs} from '../core/snapshot.mjs';
import {authorBatch,inspectCatalog,wiki} from './catalog.mjs';
import {importRunegrave,runegraveRevision} from './runegrave.mjs';

const sourcePath = 'src/run/firstSoul.ts';
const bundledSource = 'dist/js/run/firstSoul.js';
const worker = fileURLToPath(new URL('./runegrave-authoring-worker.mjs',import.meta.url));
const compiler = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const compilerRoot = resolve(dirname(compiler),'..');
const baseInputs = ['package.json','tsconfig.json','index.html','styles.css','sw.js','manifest.webmanifest',
  '.github/workflows/pages.yml','.github/workflows/ci.yml'];
const mirrorTest = 'tests/rootMirrorSyntax.test.mjs';
const exec = promisify(execFile);
const hash = bytes=>createHash('sha256').update(bytes).digest('hex');

export function roomEdits(batch, enemyIds) {
  if (batch?.baseRevision !== runegraveRevision) throw Error('Room batch must target the reviewed revision.');
  if (!Array.isArray(batch.edits) || batch.edits.length < 1 || batch.edits.length > 25 ||
    (Object.hasOwn(batch,'drafts') && (!Array.isArray(batch.drafts) || batch.drafts.length)))
    throw Error('The Runegrave writer edits one to 25 existing authored rooms.');
  return batch.edits.map(edit=>{
    if (!edit || typeof edit.id !== 'string' || !/^room:fs-(?:0[1-9]|1[0-9]|2[0-5])$/.test(edit.id) ||
      Object.keys(edit).some(key=>!['id','description','visibility','data'].includes(key)) ||
      !edit.data || Object.keys(edit.data).some(key=>key !== 'waves'))
      throw Error('Runegrave supports only authored room waves, descriptions and visibility.');
    const {waves} = edit.data;
    if (!Array.isArray(waves) || waves.length < 1 || waves.length > 3 || waves.some(wave=>
      !Array.isArray(wave) || wave.length < 1 || wave.length > 3 ||
      wave.some(enemy=>typeof enemy !== 'string' || !enemyIds.has('enemy:'+enemy))))
      throw Error('Each room requires one to three waves of one to three known enemy types.');
    return edit;
  });
}

function replacePlans(original, updated) {
  const source = ts.createSourceFile(sourcePath,original,ts.ScriptTarget.Latest,true);
  const plans = source.statements.filter(ts.isVariableStatement).flatMap(stmt=>[...stmt.declarationList.declarations])
    .find(declaration=>ts.isIdentifier(declaration.name) && declaration.name.text === 'PLANS');
  const value = plans?.initializer;
  if (!value || !ts.isAsExpression(value) || !ts.isArrayLiteralExpression(value.expression) ||
    value.expression.elements.length !== updated.entries.filter(item=>item.kind === 'room').length)
    throw Error('The reviewed Runegrave encounter registry changed shape.');
  const byId = new Map(updated.entries.filter(item=>item.kind === 'room').map(item=>[item.id,item]));
  let patched = original;
  const replacements = [];
  for (let i=value.expression.elements.length-1;i>=0;i--) {
    const id = 'room:fs-'+String(i+1).padStart(2,'0');
    const room = byId.get(id), plan = value.expression.elements[i];
    if (room.stage !== 'drafted') continue;
    const start = plan.getStart(source);
    const {line,character} = source.getLineAndCharacterOfPosition(start);
    const replacement = JSON.stringify(room.data.waves);
    replacements.push({id,line:line+1,column:character+1,original:original.slice(start,plan.end),replacement});
    patched = patched.slice(0,start)+replacement+patched.slice(plan.end);
  }
  return {patched,replacements:replacements.reverse()};
}

async function putFile(path,bytes) {
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,bytes);
}

async function runNode(work, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(SystemRoot|windir|Temp|Tmp)$/i.test(key)));
  try {
    const {stdout} = await exec(process.execPath,['--permission','--allow-fs-read='+work,
      '--max-old-space-size=512',...args],{cwd:work,windowsHide:true,env,timeout:60_000,maxBuffer:4*1024*1024});
    return stdout;
  } catch (error) {
    const failures = error.stdout?.match(/^not ok .+$/gm)?.slice(0,8).join('\n');
    throw Error('Isolated Runegrave process failed. '+(failures || (error.stderr || error.stdout)?.slice(0,1600) || error.code));
  }
}

async function testCount(work, options, tests) {
  const tap = await runNode(work,[...options,'--test','--test-isolation=none','--test-reporter=tap',...tests]);
  const passed = /^# pass (\d+)$/m.exec(tap);
  if (!passed || Number(passed[1]) < 1) throw Error('Runegrave game suite produced no passing test result.');
  return Number(passed[1]);
}

export async function qualifyRunegraveRooms(snap, batch) {
  const input = importRunegrave(snap);
  const byId = new Map(input.entries.map(item=>[item.id,item]));
  const enemyIds = new Set(input.entries.filter(item=>item.kind === 'enemy').map(item=>item.id));
  const edits = roomEdits(batch,enemyIds).map(edit=>{
    const {waves} = edit.data;
    const room = byId.get(edit.id);
    if (JSON.stringify(waves) === JSON.stringify(room.data.waves)) throw Error('Encounter plan must change: '+edit.id);
    return {...edit,references:[...new Set(waves.flat().map(enemy=>'enemy:'+enemy))],
      data:{...room.data,waves},playerData:{waves: waves.length}};
  });
  const authored = authorBatch(input,{...batch,edits});
  const rooms = authored.entries.filter(item=>item.kind === 'room');
  const plans = new Set(rooms.map(item=>JSON.stringify(item.data.waves.map(wave=>[...wave].sort()))));
  if (plans.size !== rooms.length) throw Error('Runegrave room plans duplicate an existing encounter.');
  const inputs = [...baseInputs,...[...snap.files.keys()].filter(path=>
    path.startsWith('src/') || path.startsWith('public/') || path.startsWith('js/') || /^tests\/[^/]+\.test\.mjs$/.test(path))];
  const source = rawBlobs(snap,inputs);
  const tests = inputs.filter(path=>path.startsWith('tests/'));
  if (source.size !== inputs.length || !tests.includes('tests/firstSoul.test.mjs') || !tests.includes(mirrorTest))
    throw Error('Incomplete Runegrave source build inputs.');
  const {patched,replacements} = replacePlans(source.get(sourcePath).toString('utf8'),authored);
  const work = await mkdtemp(join(tmpdir(),'foundry-content-runegrave-'));
  try {
    for (const [path,bytes] of source) await putFile(join(work,path),path === sourcePath ? patched : bytes);
    await runNode(work,['--allow-fs-read='+compilerRoot,'--allow-fs-write='+work,compiler,'-p','tsconfig.json']);
    for (const [path,bytes] of source) if (path.startsWith('public/'))
      await putFile(join(work,'dist',path.slice('public/'.length)),bytes);
    for (const path of ['index.html','styles.css']) await copyFile(join(work,path),join(work,'dist',path));
    const bundle = await readFile(join(work,bundledSource));
    const altered = authored.entries.filter(item=>item.stage === 'drafted');
    await putFile(join(work,'authored.json'),JSON.stringify(altered));
    const runtime = JSON.parse(await runNode(work,['--allow-fs-read='+worker,worker]));
    const passed = await testCount(work,[],tests.filter(path=>path !== mirrorTest));
    // This separately reviewed pinned file only spawns Node --check on the copied JS mirror.
    const mirrorPassed = await testCount(work,['--allow-child-process'],[mirrorTest]);
    const build = {pass:true,typescript:ts.version,sourceSha256:hash(patched),compiledRegistrySha256:hash(bundle),
      sourceInputBlobs:Object.fromEntries(inputs.filter(path=>!path.startsWith('tests/'))
        .map(path=>[path,snap.files.get(path).hash]))};
    const gameTests = {pass:true,tests:passed+mirrorPassed,files:tests.length};
    const catalog = {...authored,entries:authored.entries.map(item=>item.stage !== 'drafted' ? item : {
      ...item,stage:'reachable',evidence:['Isolated base '+snap.sha,'Compiled registry '+build.compiledRegistrySha256,
        'Seeded route and encounter checks '+runtime.sha256]
    })};
    const integration = {source:sourcePath,inputBlob:snap.files.get(sourcePath).hash,replacements};
    return {formatVersion:1,pass:true,revision:snap.sha,batchSha256:hash(JSON.stringify(batch)),integration,build,gameTests,runtime,
      catalog,authoring:inspectCatalog(authored),completeness:inspectCatalog(catalog),wiki:wiki(catalog,'reachable')};
  } finally {
    await rm(work,{recursive:true,force:true});
  }
}
