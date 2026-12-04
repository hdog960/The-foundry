import fs from 'node:fs';
import { dirname as nativeDir, join } from 'node:path';
import { posix as path } from 'node:path';
import ts from 'typescript';
import { blobs } from '../core/snapshot.mjs';

const root = '/project';
const stubs = '/foundry-typescript-lib';
const nativeLib = nativeDir(ts.getDefaultLibFilePath({}));
const typePath = /(?:\.d)?\.[cm]?tsx?$/i;
const dataPath = /(?:\.[cm]?[jt]sx?|\.json)$/i;
const requiredLibraries = /^lib\.(?:[a-z0-9_.]+)\.d\.ts$/i;

export function diagnoseTypes(snap, prefix = '') {
  const inScope = name=>!prefix || name === prefix || name.startsWith(prefix+'/');
  const names = [...snap.files.keys()].filter(p=>dataPath.test(p) && !/(?:package-lock\.json|\.min\.js)$/.test(p));
  const omitted = names.filter(p=>snap.files.get(p).size > 2*1024*1024);
  const data = blobs(snap,names.filter(p=>!omitted.includes(p)),24*1024*1024);
  const projectFiles = new Map([...data].map(([p,value])=>[root+'/'+p,value]));
  const configFile = data.get('tsconfig.json');
  const config = configFile === undefined ? {config:{}} : ts.parseConfigFileTextToJson(root+'/tsconfig.json',configFile);
  if (config.error || !config.config || config.config.extends || config.config.references)
    throw Error('Typecheck supports standalone tsconfig.json without extends or project references.');
  const defaults = {target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',strict:true,skipLibCheck:true};
  const converted = ts.convertCompilerOptionsFromJson({...defaults,...config.config.compilerOptions},root);
  const options = {...converted.options,noEmit:true,incremental:false,types:[],plugins:[]};
  const directories = new Set([root,stubs]);
  for (const name of projectFiles.keys())
    for (let p=path.dirname(name);p.startsWith(root);p=path.dirname(p)) directories.add(p);
  const cache = new Map();
  function text(name) {
    const normalized = path.normalize(name);
    if (projectFiles.has(normalized)) return projectFiles.get(normalized);
    const base = path.basename(normalized);
    if (path.dirname(normalized) !== stubs || !requiredLibraries.test(base)) return undefined;
    if (!cache.has(base)) {
      try { cache.set(base,fs.readFileSync(join(nativeLib,base),'utf8')); }
      catch { cache.set(base,undefined); }
    }
    return cache.get(base);
  }
  const host = {
    getSourceFile(name,ver) {
      const source = text(name);
      return source === undefined ? undefined : ts.createSourceFile(name,source,ver);
    },
    getDefaultLibFileName:opts=>stubs+'/'+ts.getDefaultLibFileName(opts),
    writeFile(){throw Error('Typecheck writes no compiler output.');},
    getCurrentDirectory:()=>root,getCanonicalFileName:p=>p,useCaseSensitiveFileNames:()=>true,getNewLine:()=>'\n',
    fileExists:name=>text(name) !== undefined,readFile:text,directoryExists:name=>directories.has(path.normalize(name)),
    getDirectories:name=>[...directories].filter(p=>p!==name && path.dirname(p)===name)
  };
  const candidates = [...data.keys()].filter(p=>typePath.test(p) && inScope(p));
  let scoped = candidates;
  if (config.config.include || config.config.exclude || config.config.files) {
    const configured = new Set(ts.parseJsonConfigFileContent(config.config,{
        useCaseSensitiveFileNames:true,
        readDirectory:(dir,extensions,excludes,includes,depth)=>ts.matchFiles(dir,extensions,excludes,includes,true,root,depth,
          folder=>({files:[...projectFiles.keys()].filter(name=>path.dirname(name)===folder).map(name=>path.basename(name)),
            directories:host.getDirectories(folder).map(name=>path.basename(name))}),p=>p),
        fileExists:host.fileExists,readFile:text
      },root,undefined,root+'/tsconfig.json').fileNames);
    scoped = candidates.filter(p=>configured.has(root+'/'+p));
  }
  if (!scoped.length) throw Error('No TypeScript sources are selected by this scope and project configuration.');
  const program = ts.createProgram(scoped.map(name=>root+'/'+name),options,host);
  const findings = [], seen = new Set();
  for (const diagnostic of [...converted.errors,...ts.getPreEmitDiagnostics(program)]) {
    const file = diagnostic.file?.fileName.startsWith(root+'/') ? diagnostic.file.fileName.slice(root.length+1) : null;
    const line = diagnostic.file && diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line+1;
    const id = [diagnostic.code,file,line,diagnostic.start].join(':');
    if (seen.has(id)) continue;
    seen.add(id);
    // Keep diagnostic text private because compiler messages can quote arbitrary source.
    findings.push({code:diagnostic.code,file,line:line || null,severity:'P2',
      confidence:[2307,2688,2792,7016].includes(diagnostic.code)?'candidate':'confirmed'});
  }
  return {formatVersion:1,sha:snap.sha,scope:prefix,checked:scoped.length,omitted,findings:findings.slice(0,500),
    suppressed:Math.max(0,findings.length-500),completeWithinLimits:!omitted.length && findings.length<=500};
}
