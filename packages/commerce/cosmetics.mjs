import { identifier } from './purchases.mjs';

// A host supplies trusted ownership and a namespace-specific selection store.
export function cosmeticWardrobe({items,defaults,owns}) {
  if (!Array.isArray(items) || !defaults || typeof owns !== 'function' || items.length > 2000)
    throw Error('Invalid wardrobe configuration.');
  const catalog = new Map();
  for (const item of items) {
    if (!identifier(item?.id) || !identifier(item.slot) || catalog.has(item.id) ||
        !(item.entitlement === null || identifier(item.entitlement)) ||
        typeof item.preview !== 'string' || !/^[\w./ -]{1,180}$/.test(item.preview) ||
        item.preview.split('/').some(segment=>!segment || segment === '.' || segment === '..'))
      throw Error('Invalid cosmetic definition.');
    const {id,slot,entitlement,preview} = item;
    catalog.set(id,{id,slot,entitlement,preview});
  }
  const fallback = new Map();
  for (const [slot,id] of Object.entries(defaults)) {
    const item = catalog.get(id);
    if (!item || item.slot !== slot || item.entitlement !== null) throw Error('A default cosmetic must be free in its own slot.');
    fallback.set(slot,id);
  }
  if (items.some(item=>!fallback.has(item.slot))) throw Error('Every cosmetic slot requires a fallback.');
  const available = item=>item && (item.entitlement === null || owns(item.entitlement) === true);
  function current(selection) {
    return Object.fromEntries([...fallback].map(([slot,id])=>{
      const item = catalog.get(Object.hasOwn(selection,slot) ? selection[slot] : null);
      return [slot,item?.slot === slot && available(item) ? item.id : id];
    }));
  }
  return {
    preview(id) {
      const item = catalog.get(id);
      return item ? {id,slot:item.slot,asset:item.preview,available:available(item)} : null;
    },
    current(selection = {}) { return current(selection); },
    equip(id,selection = {}) {
      const item = catalog.get(id);
      const equipped = current(selection);
      return available(item) ? {result:'equipped',selection:{...equipped,[item.slot]:id}} : {result:'unavailable',selection:equipped};
    }
  };
}
