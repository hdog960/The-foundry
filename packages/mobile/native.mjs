import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { rawBlobs } from '../core/snapshot.mjs';
import { repository, revision, webBlobs, webFiles } from './foldfarer.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const stringify = value => JSON.stringify(value,null,2)+'\n';
const templates = new URL('../../templates/mobile/',import.meta.url);
const plan = {
  orient:'landscape', iconSources:['icon-512.png','apple-touch-icon.png','icon.svg'],
  launchBackground:'#19394a', versionName:null, buildNumber:null,
};
const appIdPattern = /^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*){2,}$/;
const platformDirs = {android:['android','app','src','main','assets','public'],ios:['ios','App','App','public']};

function shellTarget(root, output) {
  const absolute = resolve(output);
  const target = join(realpathSync(dirname(absolute)),basename(absolute));
  const fromGame = relative(realpathSync(root),target);
  if (!fromGame || (!isAbsolute(fromGame) && fromGame.split(sep)[0] !== '..'))
    throw Error('Choose a separate, new staging directory outside the game checkout.');
  return target;
}

export function prepareFoldFarer(snap, {output, appId, appName}) {
  if (!appIdPattern.test(appId ?? '') || appId.length > 150 ||
      typeof appName !== 'string' || !appName.trim() || appName.length > 80 || /\p{C}/u.test(appName))
    throw Error('Supply an explicit reverse-DNS app ID and a display name.');
  const assets = rawBlobs(snap,webFiles,4*1024*1024);
  if (assets.size !== webFiles.length) throw Error('A required FoldFarer web asset is missing.');
  if (!assets.get('index.html').toString().includes('<head>')) throw Error('Capacitor requires a head element in index.html.');
  const manifest = JSON.parse(assets.get('manifest.webmanifest'));
  if (manifest.orientation !== plan.orient || manifest.start_url !== './')
    throw Error('FoldFarer web manifest differs from the reviewed packaging plan.');
  const target = shellTarget(snap.root,output);
  const config = {appId,appName,webDir:'www'};
  const receipt = {
    formatVersion:1,repository,revision:snap.sha,nativePlan:plan,
    files:webFiles.map(path=>({path,blob:snap.files.get(path).hash,
      sha256:digest(assets.get(path)),bytes:assets.get(path).length}))
  };
  const rootFiles = new Map(['package.json','package-lock.json','NATIVE.md'].map(path=>[path,readFileSync(new URL(path,templates))]));
  rootFiles.set('capacitor.config.json',stringify(config));
  rootFiles.set('bundle-receipt.json',stringify(receipt));
  mkdirSync(target);
  mkdirSync(join(target,'www'));
  for (const [name, data] of assets) writeFileSync(join(target,'www',name),data,{flag:'wx'});
  for (const [name, data] of rootFiles) writeFileSync(join(target,name),data,{flag:'wx'});
  return {formatVersion:1,pass:true,scope:'offline bundle and native project preparation',repository,revision,
    assets:receipt.files,lengthBytes:receipt.files.reduce((sum,item)=>sum+item.bytes,0),appId,nativePlan:plan,
    capacitorVersion:'9.0.0'};
}

function plainFile(base,path,limit) {
  const file = join(base,path);
  const stat = lstatSync(file,{throwIfNoEntry:false});
  if (!stat?.isFile() || stat.size > limit) throw Error('Missing, linked, or oversized shell file: '+path);
  return readFileSync(file);
}

export function verifyShell(directory, platform) {
  const root = realpathSync(directory);
  if (platform && !Object.hasOwn(platformDirs,platform)) throw Error('Use android or ios as the platform.');
  const config = JSON.parse(plainFile(root,'capacitor.config.json',8192));
  const receipt = JSON.parse(plainFile(root,'bundle-receipt.json',65536));
  const validConfig = config?.webDir === 'www' && appIdPattern.test(config.appId ?? '') &&
    typeof config.appName === 'string' && config.appName.trim() &&
    Object.keys(config).sort().join(',') === 'appId,appName,webDir';
  const pack = plainFile(root,'package.json',65536), lock = plainFile(root,'package-lock.json',262144);
  const issues = [];
  if (!validConfig) issues.push({rule:'unexpected-native-config'});
  if (!pack.equals(readFileSync(new URL('package.json',templates)))) issues.push({rule:'native-package-changed'});
  if (!lock.equals(readFileSync(new URL('package-lock.json',templates)))) issues.push({rule:'native-lock-changed'});
  if (!receipt || receipt.repository !== repository || receipt.revision !== revision ||
      receipt.formatVersion !== 1 || !Array.isArray(receipt.files) || receipt.files.length !== webFiles.length ||
      JSON.stringify(receipt.nativePlan) !== JSON.stringify(plan)) throw Error('Invalid native bundle receipt.');
  let web = root;
  for (const segment of platform ? platformDirs[platform] : ['www']) {
    web = join(web,segment);
    if (!lstatSync(web,{throwIfNoEntry:false})?.isDirectory()) throw Error('Missing or linked web directory.');
  }
  for (const [index,path] of webFiles.entries()) {
    const expected = receipt.files[index];
    if (expected?.path !== path || expected.blob !== webBlobs[path] ||
        !/^[0-9a-f]{64}$/.test(expected.sha256 ?? '') || !Number.isSafeInteger(expected.bytes))
      throw Error('Invalid native bundle receipt entry.');
    let contents;
    try { contents = plainFile(web,path,4*1024*1024); }
    catch { issues.push({rule:'packaged-web-file-unavailable',path}); continue; }
    const gitBlob = createHash('sha1').update('blob '+contents.length+'\0').update(contents).digest('hex');
    if (contents.length !== expected.bytes || digest(contents) !== expected.sha256 || gitBlob !== expected.blob)
      issues.push({rule:'packaged-web-file-mismatch',path});
  }
  return {formatVersion:1,pass:issues.length === 0,scope:'offline bundle receipt integrity',repository,revision,
    location:platform ?? 'web staging',files:webFiles.length,issues};
}

export function nativeToolchain() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  const localSdk = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA,'Android','Sdk') : null;
  const java = process.env.JAVA_HOME;
  return {formatVersion:1,host:process.platform,node:process.version,androidSdkLocationDetected:Boolean((sdk && existsSync(sdk)) ||
      (localSdk && existsSync(localSdk))),javaHomeDetected:Boolean(java && existsSync(java)),
    macOsHost:process.platform === 'darwin',qualification:'environment hints only'};
}
