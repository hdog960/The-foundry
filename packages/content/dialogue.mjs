import Ajv from 'ajv';
import {inspectCatalog} from './catalog.mjs';

const name = {type:'string',pattern:'^[a-z][a-z0-9-]{0,47}$'};
const contentId = {type:'string',pattern:'^[a-z][a-z0-9-]{0,47}(?::[a-z0-9][a-z0-9-]{0,63})?$'};
const textId = {type:'string',pattern:'^[a-z][a-z0-9.-]{0,99}$'};
const list = (items,maxItems)=>({type:'array',items,maxItems,uniqueItems:true});
const flagList = list(name,24);
const object = (required,properties)=>({type:'object',additionalProperties:false,required,properties});
const choice = object(['label','to'],{label:textId,to:name,set:flagList,clear:flagList,
  when:object([],{all:flagList,none:flagList})});
const node = object(['id','stage','line'],{id:name,stage:name,line:textId,ending:contentId,
  rewards:list(contentId,24),choices:{type:'array',items:choice,maxItems:12}});
const validate = new Ajv({ownProperties:true}).compile(object(
  ['schemaVersion','quest','locale','entry','text','nodes'],{
    schemaVersion:{const:1},quest:contentId,locale:{type:'string',pattern:'^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$'},
    entry:name,flags:flagList,initialFlags:flagList,requiredOutcomes:list(contentId,100),
    text:{type:'object',propertyNames:textId,maxProperties:4096,additionalProperties:{type:'string',minLength:1,maxLength:4000}},
    nodes:{type:'array',items:node,minItems:1,maxItems:256}
  }
));

export function inspectDialogue(quest, catalog) {
  if (!validate(quest)) throw Error('Invalid quest dialogue at '+validate.errors[0].instancePath+'.');
  if (catalog && !inspectCatalog(catalog).pass) throw Error('Repair catalog findings before checking dialogue rewards.');
  const nodes = new Map(), issues = [], usedText = new Set();
  const catalogIds = catalog ? new Set(catalog.entries.map(item=>item.id)) : null;
  const knownFlags = new Map((quest.flags ?? []).map((flag,index)=>[flag,1<<index]));
  function mask(flags, id) {
    return (flags ?? []).reduce((bits,flag)=>{
      if (!knownFlags.has(flag)) issues.push({code:'unknown-flag',id,target:flag});
      return bits | (knownFlags.get(flag) ?? 0);
    },0);
  }
  function useText(key,id) {
    if (Object.hasOwn(quest.text,key)) usedText.add(key);
    else issues.push({code:'missing-text',id,target:key});
  }
  const initial = mask(quest.initialFlags,quest.entry);
  for (const item of quest.nodes) {
    if (nodes.has(item.id)) {
      issues.push({code:'duplicate-node',id:item.id});
      continue;
    }
    useText(item.line,item.id);
    if (item.ending && item.choices?.length) issues.push({code:'terminal-has-choices',id:item.id});
    for (const reward of item.rewards ?? []) {
      if (!item.ending) issues.push({code:'reward-before-ending',id:item.id,target:reward});
      if (catalogIds && !catalogIds.has(reward)) issues.push({code:'missing-reward',id:item.id,target:reward});
    }
    const choices = (item.choices ?? []).map(({label,to,when,set,clear},index)=>{
      useText(label,item.id);
      const on = mask(when?.all,item.id), off = mask(when?.none,item.id);
      const add = mask(set,item.id), remove = mask(clear,item.id);
      if ((on & off) || (add & remove)) issues.push({code:'conflicting-flags',id:item.id,choice:index});
      return {label,to,on,off,add,remove};
    });
    nodes.set(item.id,{...item,choices});
  }
  if (!nodes.has(quest.entry)) issues.push({code:'missing-entry',id:quest.entry});
  for (const item of nodes.values()) for (const choice of item.choices)
    if (!nodes.has(choice.to)) issues.push({code:'missing-choice-target',id:item.id,target:choice.to});

  const states = new Map(), queue = [], seenNodes = new Set(), outcomes = new Set(), seenChoices = new Set();
  const endingStates = [];
  const maxStates = 5000;
  let limited = false;
  function state(id, flags) {
    const key = id+'#'+flags;
    if (states.has(key)) return states.get(key);
    if (states.size >= maxStates) {limited = true;return null;}
    const current = {id,flags,before:[]};
    states.set(key,current);
    queue.push(current);
    return current;
  }
  if (nodes.has(quest.entry)) state(quest.entry,initial);
  for (let index=0;index<queue.length && !limited;index++) {
    const current = queue[index], item = nodes.get(current.id);
    seenNodes.add(item.id);
    if (item.ending) {
      outcomes.add(item.ending);
      endingStates.push(current);
      continue;
    }
    item.choices.forEach(({to,on,off,add,remove},index)=>{
      if ((current.flags & on) !== on || (current.flags & off) !== 0 || !nodes.has(to)) return;
      seenChoices.add(item.id+'#'+index);
      state(to,(current.flags | add) & ~remove)?.before.push(current);
    });
  }
  if (limited) issues.push({code:'state-limit-exceeded',limit:maxStates});
  else {
    const pathsToEnding = new Set(endingStates);
    for (let index=0;index<endingStates.length;index++) {
      for (const previous of endingStates[index].before) {
        if (pathsToEnding.has(previous)) continue;
        pathsToEnding.add(previous);
        endingStates.push(previous);
      }
    }
    const trapped = new Map();
    for (const current of queue) if (!pathsToEnding.has(current))
      trapped.set(current.id,(trapped.get(current.id) ?? 0)+1);
    for (const [id,count] of trapped) issues.push({code:'trapped-state',id,count});
    for (const item of nodes.values()) {
      if (!seenNodes.has(item.id)) issues.push({code:'unreachable-node',id:item.id});
      item.choices.forEach((choice,index)=>{
        if (!seenChoices.has(item.id+'#'+index)) issues.push({code:'unreachable-choice',id:item.id,choice:index,target:choice.to});
      });
    }
    for (const id of quest.requiredOutcomes ?? [])
      if (!outcomes.has(id)) issues.push({code:'unreachable-required-outcome',id});
  }
  return {formatVersion:1,quest:quest.quest,pass:!issues.length,issues,visitedStates:states.size,
    reachableOutcomes:[...outcomes].sort(),rewardCatalogChecked:catalogIds !== null,
    localization:{locale:quest.locale,entries:Object.fromEntries([...usedText].sort().map(key=>[key,quest.text[key]]))}};
}
