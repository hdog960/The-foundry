import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { rawBlobs } from '../core/snapshot.mjs';

const origin = 'http://127.0.0.1:49152';
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const contentTypes = {
  html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8',
  svg:'image/svg+xml', png:'image/png', webmanifest:'application/manifest+json'
};

function limitedList() {
  const events = [];
  let total = 0;
  return {
    add(event) { if (++total <= 30) events.push(event); },
    report() { return {events, dropped:total-events.length}; }
  };
}

export async function runBrowserScenario({snap, scenario, executablePath, screenshotPath, engine='chromium'}) {
  if (engine !== 'chromium' && engine !== 'webkit') throw Error('Unsupported replay engine.');
  const start = performance.now();
  const duration = () => Math.round(performance.now()-start);
  const inputs = rawBlobs(snap,scenario.files,4*1024*1024);
  if (inputs.size !== scenario.files.length) throw Error('A reviewed runtime input is missing.');
  const requests = limitedList(), runtime = limitedList(), networkFailures = limitedList();
  let errors = 0, rejectedPromises = 0;
  const actions = [];
  const record = (action, detail = null) => actions.push({action,detail,elapsedMs:duration()});
  const launcher = engine === 'chromium' ? chromium : webkit;
  const browser = await launcher.launch({executablePath,headless:true,timeout:15000,
    ...(engine === 'chromium' ? {chromiumSandbox:true} : {})});
  try {
    const viewport = {...scenario.viewport};
    const context = await browser.newContext({viewport,screen:viewport,isMobile:true,hasTouch:true,
      deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
    context.setDefaultTimeout(5000);
    context.setDefaultNavigationTimeout(8500);
    const pathFor = url => url.origin === origin ? ((url.pathname === '/' ? '/index.html' : url.pathname)) : null;
    await context.routeWebSocket('**/*',ws=>ws.close());
    await context.route('**/*',async route=>{
      const request = route.request(), pathname = pathFor(new URL(request.url()));
      const key = pathname?.slice(1), body = inputs.get(key);
      const status = !body || request.method() !== 'GET' || !contentTypes[key.split('.').at(-1)] ? 404 : 200;
      requests.add({method:request.method(),resource:request.resourceType(),path:body ? pathname : pathname ? '[unlisted]' : '[external]',status:pathname ? status : 'blocked'});
      if (!pathname) return route.abort('blockedbyclient');
      if (status !== 200) return route.fulfill({status,body:''});
      return route.fulfill({status,body,contentType:contentTypes[key.split('.').at(-1)],headers:{
        'content-security-policy':csp,'x-content-type-options':'nosniff','cache-control':'no-store'
      }});
    });
    const page = await context.newPage();
    if (engine === 'chromium') {
      const devtools = await context.newCDPSession(page);
      await devtools.send('Runtime.enable');
      devtools.on('Runtime.exceptionThrown',event=>{
        if (/^Uncaught \(in promise\)/.test(event.exceptionDetails.text)) {
          rejectedPromises++;
          runtime.add({kind:'unhandled-promise'});
        }
      });
    }
    page.on('requestfailed',request=>{
      const url = request.url(), pathname = URL.canParse(url) ? pathFor(new URL(url)) : null;
      networkFailures.add({resource:request.resourceType(),path:inputs.has(pathname?.slice(1)) ? pathname : null});
    });
    page.on('console',message=>{
      const level = message.type();
      if (level === 'error' || level === 'warning') {
        const path = message.location().url;
        const pathname = URL.canParse(path) ? pathFor(new URL(path)) : null;
        runtime.add({kind:'console',level,path:inputs.has(pathname?.slice(1)) ? pathname : null,line:message.location().lineNumber+1});
      }
    });
    page.on('pageerror',()=>{errors++;runtime.add({kind:'pageerror'});});
    page.on('crash',()=>{errors++;runtime.add({kind:'crash'});});
    let expected, actual, setupError, timer;
    try {
      const deadline = new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('FoundryReplayDeadline')),40000);
      });
      ({expected,actual} = await Promise.race([scenario.replay({page,context,origin,record}),deadline]));
    } catch (error) {
      if (error?.message === 'FoundryReplayDeadline' || error?.name === 'TimeoutError') setupError='scenario-timeout';
      else throw error;
    } finally {clearTimeout(timer);}
    const pass = !setupError && typeof expected !== 'undefined' && actual === expected && errors === 0 && rejectedPromises === 0;
    let screenshotSha256;
    if (screenshotPath) {
      const image = await page.screenshot({timeout:5000});
      await writeFile(screenshotPath,image,{flag:'wx'});
      screenshotSha256 = createHash('sha256').update(image).digest('hex');
    }
    return {formatVersion:1,scenario:scenario.id,repository:scenario.repository,revision:snap.sha,
      inputBlobs:Object.fromEntries([...inputs.keys()].map(name=>[name,snap.files.get(name).hash])),
      browser:{engine,version:browser.version(),mode:'headless touch emulation',viewport},
      initialState:scenario.initialState,expected,actual,pass,setupError,runtimeErrors:errors,actions,
      requests:requests.report(),requestFailures:networkFailures.report(),runtime:runtime.report(),
      rejectedPromises:engine === 'chromium' ? rejectedPromises : null,
      screenshotSha256,elapsedMs:duration()};
  } finally {
    await browser.close({reason:'Foundry replay finished'});
  }
}
