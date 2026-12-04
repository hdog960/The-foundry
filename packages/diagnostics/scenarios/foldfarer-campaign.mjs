import { foldfarerAct } from './foldfarer-act.mjs';

const checkpoint = {...foldfarerAct.initialState,x:645,started:true};
const key = 'foldfarer.firstfold.0.1';
const guards = ['metMorrow','mended','letter','won'];
export const foldfarerCampaign = {
  id:'foldfarer-first-fold', repository:foldfarerAct.repository,
  revisions:['020caae8478deb0e8543355ae6f87d2efbe0917b'],
  files:foldfarerAct.files,viewport:foldfarerAct.viewport,initialState:checkpoint,
  async replay({page,origin,record}) {
    await page.addInitScript(({origin,key,checkpoint})=>{
      if (location.origin !== origin || window.top !== window || sessionStorage.getItem('foundry-campaign-seeded')) return;
      localStorage.setItem(key,JSON.stringify(checkpoint));
      sessionStorage.setItem('foundry-campaign-seeded','1');
    },{origin,key,checkpoint});
    const boot = async()=>{
      await page.locator('#start').click();
      await page.locator('#intro').waitFor({state:'hidden'});
    };
    const dialogue = page.locator('#dialogue');
    const advance = async()=>{
      await dialogue.waitFor({state:'visible'});
      for (let i=0;i<8 && await dialogue.isVisible();i++) await page.locator('#nextLine').click();
      if (await dialogue.isVisible()) throw Error('Dialogue exceeded reviewed action limit.');
    };
    const read = () => page.evaluate(({key,guards})=>{
      const value = JSON.parse(localStorage.getItem(key));
      return Object.fromEntries(guards.map(name=>[name,value?.[name]===true]));
    },{key,guards});
    const expect = 'mended bridge, earned letter, won encounter, preserved progression after reload';
    function outcome(actual){return {expected:expect,actual};}
    await page.goto(origin+'/',{waitUntil:'load'});
    await boot();
    await page.keyboard.press('KeyE');
    await advance();
    const repaired = await read();
    record('mend-bridge',repaired);
    if (!repaired.mended || repaired.letter || repaired.won) return outcome('invalid bridge progression');
    const travel = async (destination,x,y)=>{
      const target = await page.evaluate(({x,y})=>{
        const world = document.querySelector('#world');
        const point = new DOMPoint(x,y).matrixTransform(world.getScreenCTM());
        return {x:point.x,y:point.y};
      },{x,y});
      await page.mouse.click(target.x,target.y);
      await page.waitForFunction(({x,y})=>{
        const t = document.querySelector('#tavi')?.getAttribute('transform');
        const actor = /^translate\(([\d.]+) ([\d.]+)\)/.exec(t ?? '');
        return actor && Number.isFinite(Number(actor[1])) && Math.hypot(Number(actor[1])-x,Number(actor[2])-y)<24;
      },{x,y},{timeout:6500});
      record('navigate-'+destination,{target:[x,y]});
    };
    await travel('mila',982,652);
    await page.locator('#interact').tap();
    await advance();
    const letter = await read();
    record('receive-letter',letter);
    if (!letter.mended || !letter.letter || letter.won) return outcome('invalid letter progression');
    await travel('scrapper',1196,652);
    await page.keyboard.press('KeyE');
    await page.locator('#battle').waitFor({state:'visible'});
    for (let i=1;i<=5;i++) {
      await page.locator('[data-battle="morrow"]').click();
      const foe = await page.locator('#enemyHp').textContent();
      record('morrow-ink-needle',{turn:i,enemyHp:foe});
      if (foe !== Math.max(0,26-i*6)+' / 26') return outcome('unexpected combat health');
      if (i<5) await page.waitForFunction(()=>document.querySelector('#battleLog').textContent.includes('Choose your next move.'));
    }
    await page.locator('#battleDone').click();
    await advance();
    const won = await read();
    record('win-encounter',won);
    if (!won.won || !won.letter) return outcome('victory did not persist');
    await page.keyboard.press('Escape');
    await page.locator('#journal').waitFor({state:'visible'});
    const winShown = /✓ Cleared the Paper Scrapper/.test(await page.locator('#journalText').textContent());
    await page.locator('#resume').click();
    await page.reload({waitUntil:'load'});
    await boot();
    const restored = await read();
    record('reload-quest-checkpoint',restored);
    return outcome(winShown && Object.values(restored).every(Boolean) ? expect : 'journal or reload lost earned progression');
  }
};
