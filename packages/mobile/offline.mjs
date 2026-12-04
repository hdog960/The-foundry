import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright-core';
import { rawBlobs } from '../core/snapshot.mjs';
import { foldfarerAct } from '../diagnostics/scenarios/foldfarer-act.mjs';
import { repository, webBlobs, webFiles } from './foldfarer.mjs';

const types = {html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png',
  webmanifest:'application/manifest+json'};
const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const shell = ['/','/index.html','/styles.css','/game.js','/icon.svg','/manifest.webmanifest'];

export async function auditFoldFarerOffline(snap,executablePath) {
  const files = rawBlobs(snap,webFiles,4*1024*1024);
  if (!webFiles.every(file=>files.has(file) && snap.files.get(file).hash === webBlobs[file]))
    throw Error('The offline shell differs from its reviewed input bytes.');
  let served = 0;
  const server = createServer((request,response)=>{
    const pathname = (request.url ?? '').split('?')[0];
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    const body = files.get(file);
    if (request.method !== 'GET' || !body) { response.writeHead(404).end();return; }
    served++;
    response.writeHead(200,{'content-type':types[file.split('.').at(-1)],
      'content-security-policy':policy,'x-content-type-options':'nosniff','cache-control':'no-store'}).end(body);
  });
  server.listen(0,'127.0.0.1');
  let browser;
  try {
    await once(server,'listening');
    const address = server.address();
    const origin = 'http://127.0.0.1:'+address.port;
    browser = await chromium.launch({executablePath,chromiumSandbox:true,headless:true,timeout:15000});
    const viewport = {width:844,height:390};
    const context = await browser.newContext({viewport,screen:viewport,isMobile:true,hasTouch:true,
      reducedMotion:'reduce',serviceWorkers:'allow',acceptDownloads:false});
    context.setDefaultTimeout(5000);
    context.setDefaultNavigationTimeout(8500);
    await context.routeWebSocket('**/*',socket=>socket.close());
    await context.route('**/*',route=>new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
    const page = await context.newPage();
    let pageErrors = 0;
    page.on('pageerror',()=>pageErrors++);
    const saveKey = 'foldfarer.firstfold.0.1';
    await page.addInitScript(({key,seeded,origin})=>{
      if (location.origin !== origin || window.top !== window || sessionStorage.getItem('foundry-offline-seeded')) return;
      localStorage.setItem(key,JSON.stringify(seeded));
      sessionStorage.setItem('foundry-offline-seeded','1');
    },{key:saveKey,seeded:foldfarerAct.initialState,origin});
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.locator('#start').tap();
    await page.locator('#intro').waitFor({state:'hidden'});
    await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller),null,{timeout:9000});
    const cache = await page.evaluate(async expected=>{
      const names = await caches.keys();
      const active = names.filter(name=>name.startsWith('foldfarer-shell-'));
      const resources = await Promise.all(expected.map(async path=>({path,present:Boolean(await caches.match(path))})));
      return {active,resources};
    },shell);
    const tavi = page.locator('#tavi');
    function position(transform) {
      const value = /^translate\(([\d.]+) ([\d.]+)\)/.exec(transform ?? '');
      if (!value) throw Error('The player transform could not be read.');
      return Number(value[1]);
    }
    const initialX = position(await tavi.getAttribute('transform'));
    const movement = page.locator('[data-move="right"]');
    const box = await movement.boundingBox();
    if (!box) throw Error('Movement control is not available.');
    const dev = await context.newCDPSession(page);
    await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
    try {
      await page.waitForFunction(x=>{
        const match = /^translate\(([\d.]+)/.exec(document.querySelector('#tavi')?.getAttribute('transform') ?? '');
        return match && Number(match[1]) > x+7;
      },initialX,{timeout:2500});
    } finally { await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}); }
    const movedX = position(await tavi.getAttribute('transform'));
    await context.setOffline(true);
    const requestsBefore = served;
    await page.reload({waitUntil:'load'});
    const receivedDuringOffline = served-requestsBefore;
    const progress = await page.evaluate(key=>{
      const {x,area,metMorrow} = JSON.parse(localStorage.getItem(key));
      return {x,area,metMorrow,controlled:Boolean(navigator.serviceWorker.controller)};
    },saveKey);
    await page.locator('#start').tap();
    await page.locator('#intro').waitFor({state:'hidden'});
    const offlineX = position(await tavi.getAttribute('transform'));
    const assertions = {
      distinctCache:cache.active.length === 1,shellComplete:cache.resources.every(item=>item.present),
      offlineControlled:progress.controlled,noServerRequestsDuringOffline:receivedDuringOffline === 0,
      savePreserved:progress.metMorrow === true && progress.area === 'folio' &&
        Math.abs(progress.x-movedX) < 2 && Math.abs(offlineX-movedX) < 2,
      noUncaughtErrors:pageErrors === 0
    };
    return {formatVersion:1,repository,revision:snap.sha,scope:'Chromium loopback service worker and synthetic save',
      pass:Object.values(assertions).every(Boolean),assertions,browserVersion:browser.version(),viewport,
      cache,movement:{initialX,movedX,offlineX},progress,receivedDuringOffline,pageErrors,inputBlobs:webBlobs};
  } finally {
    try { await browser?.close(); }
    finally { server.closeAllConnections(); await new Promise(resolve=>server.close(()=>resolve())); }
  }
}
