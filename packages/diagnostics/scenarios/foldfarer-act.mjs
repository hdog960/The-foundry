export const foldfarerAct = {
  id:'foldfarer-second-thumb-act',
  repository:'hdog960/Fold-farer',
  revisions:[
    '048de9b39048c506fd26050553718db346e12bf1',
    '335b9765e50da6e0f9033cdf89c91924eaa5ec0d'
  ],
  viewport:{width:844,height:390},
  files:['index.html','game.js','styles.css','manifest.webmanifest','icon.svg','apple-touch-icon.png','icon-192.png'],
  initialState:{
    started:true,x:355,y:654,facing:1,direction:'down',area:'folio',
    threadSample:false,metMorrow:true,mended:false,letter:false,won:false
  },
  async replay({page,context,origin,record}) {
    await page.addInitScript(({origin,save})=>{
      if (location.origin === origin && window.top === window) {
        localStorage.setItem('foldfarer.firstfold.0.1',JSON.stringify(save));
      }
    },{origin,save:this.initialState});
    await page.goto(origin+'/',{waitUntil:'load'});
    await page.locator('#start').click();
    const state = async () => page.evaluate(()=>({
      dialogueVisible:document.querySelector('#dialogue').getClientRects().length > 0,
      transform:document.querySelector('#tavi').getAttribute('transform'),
      moving:document.querySelector('[data-move="right"]').classList.contains('active')
    }));
    const dialogue = page.locator('#dialogue');
    await dialogue.waitFor({state:'hidden'});
    await page.locator('#intro').waitFor({state:'hidden'});
    record('start-from-synthetic-folio-checkpoint');
    for (const step of this.warmups ?? []) {
      if (step === 'inspect-journal') {
        await page.keyboard.press('Escape');
        await page.locator('#journal').waitFor({state:'visible'});
        await page.keyboard.press('Escape');
        await page.locator('#journal').waitFor({state:'hidden'});
      } else if (step === 'inspect-actor') {
        await state();
      } else throw Error('Unknown replay warmup.');
      record(step);
    }
    const targets = ['[data-move="right"]','#interact'];
    const contacts = [];
    for (const [i,selector] of targets.entries()) {
      const box = await page.locator(selector).boundingBox();
      if (!box) throw Error('Setup failed: touch target missing.');
      const point = {x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)};
      const hit = await page.evaluate(({selector,x,y})=>document.querySelector(selector).contains(document.elementFromPoint(x,y)),{selector,...point});
      if (!hit) throw Error('Setup failed: touch target obscured at '+selector+'.');
      contacts.push({id:i+1,...point,radiusX:4,radiusY:4,force:1});
    }
    const cdp = await context.newCDPSession(page);
    const send = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const before = await state();
    try {
      record('press-movement-thumb',contacts[0]);
      await send('touchStart',contacts.slice(0,1));
      await page.waitForFunction(previous=>{
        const move = document.querySelector('[data-move="right"]');
        return move.classList.contains('active') && document.querySelector('#tavi').getAttribute('transform') !== previous;
      },before.transform,{timeout:1500});
      const moving = await state();
      record('movement-confirmed',{transform:moving.transform});
      record('press-act-while-movement-held',contacts);
      await send('touchStart',contacts);
      try { await dialogue.waitFor({state:'visible',timeout:700}); }
      catch (error) { if (error.name !== 'TimeoutError') throw error; }
      const after = await state();
      record('observe-before-either-thumb-is-released',{dialogueVisible:after.dialogueVisible,moving:after.moving});
      return {expected:'dialogue opened and movement released on ACT touch-down',
        actual:after.dialogueVisible ? (after.moving ? 'dialogue opened but movement stayed active' :
          'dialogue opened and movement released on ACT touch-down') : 'dialogue stayed closed on ACT touch-down'};
    } finally {
      await send('touchCancel',[]);
      record('cancel-touch-contacts');
    }
  }
};
