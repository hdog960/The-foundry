import { runBrowserScenario } from '../diagnostics/browser.mjs';
import { bitBazaarSnapshot, game } from './bit-bazaar.mjs';

const entry = 'preview-v0.62.0.html';
const files = [entry,'style-v0.62.0.css','game-v0.62.0.js','manifest.webmanifest','icon.png',
  ...('collection.js collection-extension.js optimized-sprites.js figurines.png decor-v0.19.js '+
    'decor-expansion-v0.20.js decor-expansion-v0.21.js decor-expansion-v0.22.js decor-expansion-v0.25.js '+
    'decor-sites-v0.26.js decor-endcaps-v0.28.js decor-art-v0.28.js decor-art-v0.29.js decor-art-v0.32.js '+
    'decor-sites-v0.32.js decor-art-v0.33.js decor-sites-v0.33.js decor-art-v0.34.js decor-sites-v0.34.js '+
    'decor-art-v0.35.js decor-sites-v0.35.js decor-art-v0.36.js decor-art-v0.37.js decor-sites-v0.36.js '+
    'decor-workshop-v0.46.js room-workshop-v0.46.js decor-runtime-v0.52.js decor-map-v0.38.js decor-world-v0.41.js '+
    'decor-visibility-v0.41.js figure-integrity-v0.43.js achievements-v0.57.js finale-v0.58.js postgame-v0.59.js '+
    'showcase-v0.60.js postcards-v0.61.js visibility-v0.62.js save-manager-v0.58.js cowards-glasses-v0.54.js '+
    'lifetime-honors-v0.55.js journeys-v0.56.js boot-recovery-v0.50.js device-qa-v0.52.js')
    .split(' ').map(name=>'assets/'+name)];
const keys = {legacy:'bit-bazaar-save-v1',current:'bit-bazaar-save-v3',
  previous:'bit-bazaar-v3-before-file-import',raw:'bit-bazaar-v3-unreadable-raw-backup'};
const rows = Array.from({length:20},()=>Array.from({length:5},()=>[]));
rows[7][2] = [10,11,12,13,14,15,16,17,18,19];
const legacy = {version:1,rows,tote:[25],selected:25,player:{x:35,z:68,yaw:0.31,pitch:0}};
const corrupt = ' { "version":1, "rows" : [\n';

function backupFile(save) {
  return {name:'synthetic-backup.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({format:'bit-bazaar-save-backup',exportVersion:1,save}))};
}

async function replay({page,origin,record}) {
  const checks = [];
  function check(action, pass) {
    checks.push(pass);
    record(action,{pass});
  }
  await page.addInitScript(({origin,legacy,key})=>{
    if (location.origin !== origin || window.top !== window || sessionStorage.getItem('foundry-bazaar-seeded')) return;
    localStorage.setItem(key,JSON.stringify(legacy));
    sessionStorage.setItem('foundry-bazaar-seeded','1');
  },{origin,legacy,key:keys.legacy});
  await page.goto(origin+'/'+entry,{waitUntil:'load'});
  const migrated = await page.evaluate(({keys,legacy})=>{
    const live = window.BitBazaarQA.snapshotNow();
    const persisted = JSON.parse(localStorage.getItem(keys.current));
    return {persisted,pass:persisted?.version === 1 && live.rows.length === 60 &&
      JSON.stringify(live.slots[14][2]) === JSON.stringify(legacy.rows[7][2]) &&
      live.lifetimePerfect.includes(1) && live.selected === 25 && live.tote[0] === 25 &&
      live.seenFigures.includes(25) && live.player.yaw === legacy.player.yaw &&
      JSON.stringify(live) === JSON.stringify(persisted) && window.BitBazaarQA.figureIntegrity().ok &&
      localStorage.getItem(keys.legacy) === JSON.stringify(legacy)};
  },{keys,legacy});
  check('Legacy migration preserves progression',migrated.pass);
  await page.reload({waitUntil:'load'});
  check('Migrated shop reopens without changing progression',await page.evaluate(({key,expected})=>
    localStorage.getItem(key) === expected && JSON.stringify(window.BitBazaarQA.snapshotNow()) === expected,
  {key:keys.current,expected:JSON.stringify(migrated.persisted)}));

  // Write after pagehide on the current page, so its legitimate autosave cannot preempt the fault setup.
  await page.evaluate(({keys,corrupt,prior})=>{
    window.BitBazaarSaveHold = true;
    localStorage.setItem(keys.previous,prior);
    localStorage.setItem(keys.current,corrupt);
  },{keys,corrupt,prior:JSON.stringify(migrated.persisted)});
  await page.reload({waitUntil:'load'});
  await page.locator('#bootRecovery').waitFor({state:'visible'});
  await page.evaluate(()=>{
    const create = URL.createObjectURL.bind(URL);
    URL.createObjectURL = blob=>{
      window.foundryRawExport = blob.text();
      return create(blob);
    };
  });
  await page.locator('#bootRecoveryRaw').click();
  check('Corrupt startup holds autosaves and exports exact raw bytes',await page.evaluate(async ({key,corrupt})=>
    window.BitBazaarSaveHold === true && window.BitBazaarQA.saveNow() === false &&
    localStorage.getItem(key) === corrupt && await window.foundryRawExport === corrupt,{key:keys.current,corrupt}));

  const input = page.locator('#bootRecoveryFile');
  await input.setInputFiles({name:'malformed.json',mimeType:'application/json',buffer:Buffer.from('{truncated')});
  await page.waitForFunction(()=>document.querySelector('#bootRecoveryStatus').textContent.includes('RESTORE NOT COMPLETED'));
  const safeAfterMalformed = await page.evaluate(({keys,corrupt,prior})=>
    localStorage.getItem(keys.current) === corrupt && localStorage.getItem(keys.previous) === prior &&
    localStorage.getItem(keys.raw) === null,{keys,corrupt,prior:JSON.stringify(migrated.persisted)});

  const restored = {...migrated.persisted,player:{...migrated.persisted.player,yaw:0.47}};
  await page.evaluate(key=>{
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name,value) {
      if (this === localStorage && name === key) throw new DOMException('Synthetic browser quota failure','QuotaExceededError');
      return set.call(this,name,value);
    };
    window.foundryUndoQuotaFixture = ()=>{ Storage.prototype.setItem = set; };
  },keys.current);
  const accept = dialog=>dialog.accept();
  page.once('dialog',accept);
  await input.setInputFiles(backupFile(restored));
  await page.waitForFunction(()=>document.querySelector('#bootRecoveryStatus').textContent.includes('RESTORE NOT COMPLETED'));
  const safeAfterQuota = await page.evaluate(({keys,corrupt,prior})=>{
    window.foundryUndoQuotaFixture();
    return localStorage.getItem(keys.current) === corrupt && localStorage.getItem(keys.previous) === prior &&
      localStorage.getItem(keys.raw) === corrupt && window.BitBazaarSaveHold && !window.BitBazaarImportInProgress;
  },{keys,corrupt,prior:JSON.stringify(migrated.persisted)});
  check('Malformed and quota-rejected files preserve recovery copies',safeAfterMalformed && safeAfterQuota);

  page.once('dialog',accept);
  await Promise.all([page.waitForEvent('load'),input.setInputFiles(backupFile(restored))]);
  check('Valid backup file restores and reopens live progression',await page.evaluate(({keys,prior,expected,corrupt,legacy})=>
    document.querySelector('#bootRecovery').hidden && !window.BitBazaarSaveHold && window.BitBazaarQA.figureIntegrity().ok &&
    JSON.stringify(window.BitBazaarQA.snapshotNow()) === expected &&
    localStorage.getItem(keys.current) === expected && localStorage.getItem(keys.previous) === prior &&
    localStorage.getItem(keys.raw) === corrupt && localStorage.getItem(keys.legacy) === JSON.stringify(legacy),
  {keys,prior:JSON.stringify(migrated.persisted),expected:JSON.stringify(restored),corrupt,legacy}));
  return {expected:true,actual:checks.every(Boolean)};
}

export function verifyBitBazaarBrowser(repo,executablePath) {
  return runBrowserScenario({snap:bitBazaarSnapshot(repo),executablePath,scenario:{
    id:'bit-bazaar-historical-save-browser',repository:game,files,viewport:{width:844,height:390},
    initialState:{namespace:keys.legacy,rows:20,source:'synthetic'},replay,
  }});
}
