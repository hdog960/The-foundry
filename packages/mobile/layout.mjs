import { runBrowserScenario } from '../diagnostics/browser.mjs';
import { foldfarerAct } from '../diagnostics/scenarios/foldfarer-act.mjs';
import { repository, webFiles } from './foldfarer.mjs';

export const profiles = {
  'compact-landscape': {width:667,height:375,insets:{top:0,left:0,right:0,bottom:0}},
  'iphone-safe-area': {width:844,height:390,insets:{top:0,left:44,right:44,bottom:21}},
  'android-gesture-area': {width:800,height:360,insets:{top:0,left:0,right:0,bottom:24}},
  'tablet-landscape': {width:1024,height:768,insets:{top:0,left:0,right:0,bottom:20}},
  'portrait-to-landscape': {width:390,height:844,insets:{top:0,left:0,right:0,bottom:0},rotate:true},
};

const targets = ['[data-move="up"]','[data-move="left"]','[data-move="down"]','[data-move="right"]','#interact','#journalButton'];
const minimumTargetPx = 30; // FoldFarer's existing mobile QA floor.
const expected = 'layout and input checks passed';

// Accept just the fields read by portable browser-side layout measurements.
export function inspectLayout(observed, insets, minimum = minimumTargetPx) {
  const {controls,viewport,documentExtent} = observed;
  const issues = [];
  for (const {selector,box,hit,labelClipped} of controls) {
    if (!box) { issues.push({rule:'missing-control',selector}); continue; }
    if (!hit) issues.push({rule:'blocked-control',selector});
    if (labelClipped) issues.push({rule:'clipped-label',selector});
    if (Math.min(box.width,box.height) < minimum - 0.5)
      issues.push({rule:'touch-target-size',selector,minimumPx:minimum});
    if (box.x < -0.5 || box.y < -0.5 || box.x + box.width > viewport.width + 0.5 || box.y + box.height > viewport.height + 0.5)
      issues.push({rule:'viewport-intersection',selector});
    else if (box.x < insets.left - 0.5 || box.y < insets.top - 0.5 ||
        box.x + box.width > viewport.width - insets.right + 0.5 || box.y + box.height > viewport.height - insets.bottom + 0.5)
      issues.push({rule:'safe-area-intersection',selector});
  }
  for (const [i,a] of controls.entries()) {
    for (const b of controls.slice(i+1)) {
      if (!a.box || !b.box) continue;
      const span = axis => {
        const length = axis === 'x' ? 'width' : 'height';
        return Math.min(a.box[axis]+a.box[length],b.box[axis]+b.box[length])-Math.max(a.box[axis],b.box[axis]);
      };
      if (span('x') > 1 && span('y') > 1) issues.push({rule:'controls-overlap',selector:a.selector,with:b.selector});
    }
  }
  if (documentExtent.width > viewport.width+1 || documentExtent.height > viewport.height+1) issues.push({rule:'document-scroll'});
  return issues;
}

function makeScenario(name) {
  const {width,height,insets,rotate} = profiles[name];
  return {
    id:'foldfarer-mobile-'+name, repository, viewport:{width,height},
    files:webFiles.filter(file=>file !== 'sw.js'),
    initialState:foldfarerAct.initialState,
    async replay({page,context,origin,record}) {
      await page.addInitScript(({origin,save})=>{
        if (location.origin === origin && window.top === window) {
          localStorage.setItem('foldfarer.firstfold.0.1',JSON.stringify(save));
        }
      }, {origin,save:this.initialState});
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets});
      await page.goto(origin+'/',{waitUntil:'load'});
      const issues = [];
      const rotationPrompt = () => page.evaluate(()=>getComputedStyle(document.body,'::before').content.includes('Rotate your iPhone'));
      if (rotate) {
        const wasVisible = await rotationPrompt();
        await page.setViewportSize({width:height,height:width});
        const stillVisible = await rotationPrompt();
        record('orientation-transition',{from:'portrait',to:'landscape',wasVisible,stillVisible});
        if (!wasVisible || stillVisible) issues.push({rule:'rotation-prompt'});
      }
      await page.locator('#start').tap();
      await page.locator('#intro').waitFor({state:'hidden'});
      const observed = await page.evaluate(selectors=>{
        const viewport = {width:innerWidth,height:innerHeight};
        const documentExtent = {width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight};
        const controls = selectors.map(selector=>{
          const element = document.querySelector(selector);
          const rect = element?.getBoundingClientRect();
          if (!rect?.width || !rect.height) return {selector,box:null};
          const {x,y,width,height} = rect;
          const hit = element.contains(document.elementFromPoint(x+width/2,y+height/2));
          const labelClipped = element.scrollWidth > element.clientWidth+1 || element.scrollHeight > element.clientHeight+1;
          return {selector,box:{x,y,width,height},hit,labelClipped};
        });
        return {controls,viewport,documentExtent};
      },targets);
      issues.push(...inspectLayout(observed,insets));
      record('measure-layout',{...observed,insets,issues});
      const right = observed.controls.find(c=>c.selector === '[data-move="right"]');
      if (right?.hit) {
        const before = await page.locator('#tavi').getAttribute('transform');
        const {x,y,width,height} = right.box;
        const touchPoints = [{id:1,x:x+width/2,y:y+height/2}];
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
        try {
          await page.waitForFunction(({selector,transform})=>document.querySelector(selector).classList.contains('active') &&
            document.querySelector('#tavi').getAttribute('transform') !== transform,{selector:right.selector,transform:before},{timeout:1300});
          record('movement-after-touch-down');
        } catch (error) {
          if (error.name !== 'TimeoutError') throw error;
          issues.push({rule:'no-movement-after-touch-down'});
        } finally {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        }
        if (await page.locator(right.selector).evaluate(el=>el.classList.contains('active'))) issues.push({rule:'movement-active-after-cancel'});
        record('cancel-movement');
      }
      const performance = await page.evaluate(()=>new Promise(resolve=>{
        const deltas = [];
        const timer = setTimeout(()=>resolve({sample:'timed-out',frames:deltas.length}),2500);
        let prior;
        function frame(now) {
          if (prior !== undefined) deltas.push(now-prior);
          prior = now;
          if (deltas.length < 24) { requestAnimationFrame(frame); return; }
          const sorted = deltas.slice().sort((a,b)=>a-b);
          const navigation = performance.getEntriesByType('navigation')[0];
          clearTimeout(timer);
          resolve({domContentLoadedMs:navigation.domContentLoadedEventEnd,
            loadMs:navigation.loadEventEnd,p50FrameMs:sorted[11],p95FrameMs:sorted[22],frames:deltas.length});
        }
        requestAnimationFrame(frame);
      }));
      if (performance.sample === 'timed-out') issues.push({rule:'frame-sample-timeout'});
      record('sample-frame-pacing',performance);
      return {expected, actual:issues.length ? issues.map(issue=>issue.rule+('selector' in issue ? ' '+issue.selector : '')).join('; ') : expected};
    }
  };
}

export async function auditFoldFarer(snap, browser, names, screenshotPath) {
  const reports = [];
  for (const name of names) {
    reports.push(await runBrowserScenario({snap,scenario:makeScenario(name),executablePath:browser,screenshotPath}));
  }
  return {formatVersion:1,pass:reports.every(report=>report.pass),reports};
}
