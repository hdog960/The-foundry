import { createHash } from 'node:crypto';
import { blobs, originSlug } from '../core/snapshot.mjs';
import { runBrowserScenario } from '../diagnostics/browser.mjs';
import { inspectCatalog } from './catalog.mjs';

const revision = '426b534372affd7e3f2ca8f0b674cb12ab7bec1c';
const repository = 'hdog960/The-Bit-Bazaar';
export async function importBitBazaar(snap, executablePath) {
  if (snap.sha !== revision || originSlug(snap.root)?.toLowerCase() !== repository.toLowerCase())
    throw Error('The Bit Bazaar catalog import requires the reviewed game pin.');
  const index = blobs(snap,['index.html']).get('index.html');
  const resources = [...index.matchAll(/\b(?:src|href)="\.\/([\w./-]+\.(?:js|css|webmanifest|png))(?:\?[^"]*)?"/g)].map(match=>match[1]);
  if (!resources.includes('game-v0.62.0.js') || !resources.includes('assets/decor-art-v0.37.js'))
    throw Error('The reviewed Bit Bazaar entrypoint is incomplete.');
  let observations;
  const scenario = {
    id:'bit-bazaar-decor-catalog',repository,viewport:{width:390,height:844},
    files:[...new Set(['index.html',...resources])],
    initialState:'Fresh disposable browser storage',
    async replay({page,origin,record}) {
      await page.goto(origin+'/',{waitUntil:'load'});
      await page.waitForFunction(()=>globalThis.BIT_BAZAAR_DECOR?.items?.length === 180);
      observations = await page.evaluate(()=>{
        const catalog = globalThis.BIT_BAZAAR_DECOR;
        return {items:catalog.items.map(({id,name,category,mount,price,description})=>({id,name,category,mount,price,description})),
          thumbnails:catalog.items.map(({id})=>catalog.thumbnail(id)),
          mounts:catalog.slots.length,uniqueMounts:new Set(catalog.slots.map(slot=>slot.id)).size};
      });
      const available = observations.thumbnails.filter(src=>src.startsWith('data:image/png;base64,')).length;
      record('read-initialized-decoration-registry',{items:observations.items.length,mounts:observations.mounts,available});
      return {expected:'180 decor items and PNG thumbnails, 232 unique mount positions',
        actual:observations.items.length+' decor items and '+(available===180?'PNG thumbnails':available+' PNG thumbnails')+
          ', '+observations.uniqueMounts+' unique mount positions'};
    }
  };
  const replay = await runBrowserScenario({snap,scenario,executablePath});
  if (!observations) throw Error('Bit Bazaar decoration registry did not initialize.');
  const entries = observations.items.map(({id,name,category,mount,price,description})=>
    ({id:'decor:'+id,kind:'decor',title:name,stage:'integrated',description,
      evidence:['Runtime registry at '+revision],data:{category,mount,price,priceUnit:'perfected shelf rows'}}));
  const catalog = {schemaVersion:1,project:'bit-bazaar',revision,entries};
  const verification = inspectCatalog(catalog);
  const thumbnailHashes = observations.thumbnails.map(value=>createHash('sha256').update(value).digest('hex'));
  const distinctThumbnails = new Set(thumbnailHashes).size;
  const validEarnedPrices = observations.items.every(item=>Number.isSafeInteger(item.price) && item.price >= 0);
  return {pass:replay.pass && verification.pass && distinctThumbnails === 180 && validEarnedPrices,
    replay,verification,catalog,distinctThumbnails,validEarnedPrices};
}
