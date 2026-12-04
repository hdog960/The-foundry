import ts from 'typescript';
import { blobs, originSlug } from '../core/snapshot.mjs';

export const runegraveRevision = '9a7ec72d6d83414141ff2c02aa20f22484afcb17';
const route = 'src/run/firstSoul.ts';
const enemy = 'src/enemies/encounters.ts';
const realms = 'src/content/realmCatalog.ts';

function readValue(node) {
  if (ts.isAsExpression(node)) return readValue(node.expression);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(readValue);
  if (ts.isObjectLiteralExpression(node) && node.properties.every(p=>ts.isPropertyAssignment(p) && ts.isIdentifier(p.name)))
    return Object.fromEntries(node.properties.map(p=>[p.name.text,readValue(p.initializer)]));
  if (ts.isCallExpression(node) && node.arguments.length === 1 && node.expression.getText() === 'Object.freeze')
    return readValue(node.arguments[0]);
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'contentId' &&
      node.arguments.length === 2 && node.arguments.every(ts.isStringLiteral))
    return node.arguments.map(a=>a.text).join(':');
  throw Error('Runegrave catalog syntax changed. Review extractor before updating the pin.');
}

export function importRunegrave(snap) {
  if (originSlug(snap.root)?.toLowerCase() !== 'hdog960/runegrave' || snap.sha !== runegraveRevision)
    throw Error('Runegrave catalog import requires the reviewed game pin.');
  const sources = blobs(snap,[route,enemy,realms]);
  function read(path,name) {
    const source = ts.createSourceFile(path,sources.get(path),ts.ScriptTarget.Latest,true);
    for (const stmt of source.statements) {
      if (!ts.isVariableStatement(stmt)) continue;
      for (const d of stmt.declarationList.declarations)
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) return readValue(d.initializer);
    }
    throw Error('Runegrave declaration is missing: '+name);
  }
  const families = read(route,'FAMILIES');
  const plans = read(route,'PLANS');
  const enemies = read(enemy,'ENEMY_KINDS');
  const relics = read(route,'FIRST_SOUL_RELICS');
  if (families.length !== 5 || plans.length !== 25 || relics.length !== 8) throw Error('Runegrave pinned catalog reconciliation failed.');
  const evidence = path=>[path+' @ '+snap.sha];
  const entries = [
    ...enemies.map(name=>({id:'enemy:'+name,kind:'enemy',title:name,stage:'implemented',evidence:evidence(enemy)})),
    ...plans.map((waves,index)=>{
      const family = families[Math.floor(index/5)];
      return {id:'room:fs-'+String(index+1).padStart(2,'0'),kind:'room',title:family.title+' · '+(index%5+1),
        stage:'implemented',references:[...new Set(waves.flat().map(kind=>'enemy:'+kind))],
        evidence:evidence(route),data:{waves,family:family.family,strength:1+Math.floor(index/10)}};
    }),
    ...relics.map(({id,name,description,rune,quality})=>({id:'relic:'+id,kind:'relic',title:name,description,
      stage:'implemented',evidence:evidence(route),data:{rune,quality}})),
    ...read(realms,'PLANNED_REALMS').map(({id,name})=>({id,kind:'realm',title:name,
      stage:'planned',evidence:evidence(realms)}))
  ];
  return {schemaVersion:1,project:'runegrave',revision:snap.sha,entries};
}
