import Ajv from 'ajv';

const stages = ['planned','drafted','authored','visually-complete','implemented','integrated','tested','reachable','qualified'];
const id = {type:'string',pattern:'^[a-z][a-z0-9-]{0,47}(?::[a-z0-9][a-z0-9-]{0,63})?$'};
const links = {type:'array',items:id,uniqueItems:true,maxItems:100};
const label = {type:'string',minLength:1,maxLength:200,pattern:'^[^\\u0000-\\u001f]+$'};
const version = {type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER};
const sha = {type:'string',pattern:'^[a-f0-9]{40}$'};
const metadata = {
  title:label, description:{type:'string',maxLength:4000}, requires:links, references:links,
  category:id, asset:{type:'string',maxLength:240,pattern:'^[a-zA-Z0-9_-]+(?:[./][a-zA-Z0-9_-]+)*$'},
  visibility:{enum:['public','spoilers','developer']},
  data:{type:'object',maxProperties:100}, playerData:{type:'object',maxProperties:100}
};
const entry = {type:'object',additionalProperties:false,required:['id','kind','title','stage'],properties:{
  ...metadata,id,kind:id,stage:{enum:stages},evidence:{type:'array',items:label,uniqueItems:true,maxItems:20}
}};
export const schema = {type:'object',additionalProperties:false,required:['schemaVersion','project','entries'],properties:{
  schemaVersion:{const:1},project:id,revision:sha,contentVersion:version,
  roots:links,entries:{type:'array',items:entry,maxItems:20000}
}};
const ajv = new Ajv({ownProperties:true});
const validate = ajv.compile(schema);
const validateEntries = ajv.compile({type:'array',items:entry,maxItems:20000});
const validateBatch = ajv.compile({
  type:'object',additionalProperties:false,required:['schemaVersion','baseVersion'],
  properties:{
    schemaVersion:{const:1},baseVersion:version,baseRevision:sha,
    templates:{type:'object',maxProperties:100,propertyNames:id,additionalProperties:{
      type:'object',additionalProperties:false,required:['kind'],properties:{...metadata,kind:id}
    }},
    drafts:{type:'array',maxItems:20000,items:{type:'object',additionalProperties:false,
      required:['id'],properties:{...metadata,id,kind:id,template:id}}},
    edits:{type:'array',maxItems:20000,items:{type:'object',additionalProperties:false,
      required:['id'],minProperties:2,properties:{...metadata,id}}}
  }
});

export function inspectCatalog(catalog) {
  if (!validate(catalog)) throw Error('Invalid content catalog at '+validate.errors[0].instancePath+'.');
  const entries = new Map(), issues = [];
  const totals = Object.fromEntries(stages.map(stage=>[stage,0]));
  for (const item of catalog.entries) {
    if (entries.has(item.id)) {issues.push({code:'duplicate-id',id:item.id});continue;}
    entries.set(item.id,item);
    totals[item.stage]++;
    if (stages.indexOf(item.stage) >= stages.indexOf('tested') && !item.evidence?.length)
      issues.push({code:'missing-stage-evidence',id:item.id});
  }
  for (const item of entries.values()) {
    for (const target of [...new Set([...(item.requires ?? []),...(item.references ?? [])])])
      if (!entries.has(target)) issues.push({code:'missing-reference',id:item.id,target});
  }
  const marked = new Map();
  for (const id of entries.keys()) {
    if (marked.has(id)) continue;
    marked.set(id,'visiting');
    const stack = [[id,(entries.get(id).requires ?? []).values()]];
    while (stack.length) {
      const [current,targets] = stack.at(-1);
      const {value:target,done} = targets.next();
      if (done) {marked.set(current,'seen');stack.pop();continue;}
      if (!entries.has(target)) continue;
      if (marked.get(target) === 'visiting') issues.push({code:'prerequisite-cycle',id:current,target});
      if (!marked.has(target)) {
        marked.set(target,'visiting');
        stack.push([target,(entries.get(target).requires ?? []).values()]);
      }
    }
  }
  const reachableIds = new Set(), pending = [...(catalog.roots ?? [])];
  for (const target of pending) if (!entries.has(target)) issues.push({code:'missing-root',id:target});
  while (pending.length) {
    const key = pending.pop();
    if (!entries.has(key) || reachableIds.has(key)) continue;
    reachableIds.add(key);
    const item = entries.get(key);
    pending.push(...(item.references ?? []),...(item.requires ?? []));
  }
  const unreachableCandidates = catalog.roots ? [...entries.keys()].filter(id=>!reachableIds.has(id)) : null;
  return {schemaVersion:1,project:catalog.project,revision:catalog.revision,pass:!issues.length,
    distinctEntries:entries.size,totals,issues,unreachableCandidates};
}

export function appendDrafts(catalog, drafts) {
  if (!inspectCatalog(catalog).pass) throw Error('Repair existing catalog findings before batch authoring.');
  if (!validateEntries(drafts) || drafts.some(item=>item.stage !== 'drafted' || item.evidence?.length))
    throw Error('Batch input must contain drafted entries without qualification evidence.');
  const result = {...catalog,entries:[...catalog.entries,...drafts]};
  if (!inspectCatalog(result).pass) throw Error('Draft batch contains conflicts, invalid references or cyclic prerequisites.');
  return result;
}

export function authorBatch(catalog, batch) {
  if (!inspectCatalog(catalog).pass) throw Error('Repair existing catalog findings before authoring.');
  if (!validateBatch(batch)) throw Error('Invalid batch metadata at '+validateBatch.errors[0].instancePath+'.');
  const {templates = {}, drafts = [], edits = []} = batch;
  const current = catalog.contentVersion ?? 0;
  if (batch.baseVersion !== current || batch.baseRevision !== catalog.revision || current >= Number.MAX_SAFE_INTEGER)
    throw Error('Batch base version and revision must match the catalog.');
  if (!edits.length && !drafts.length) throw Error('Batch must contain an edit or draft.');
  const remaining = new Map(edits.map(edit=>[edit.id,edit]));
  if (remaining.size !== edits.length) throw Error('Batch contains conflicting edits.');
  const entries = catalog.entries.map(item=>{
    const edit = remaining.get(item.id);
    if (!edit) return item;
    remaining.delete(item.id);
    const {evidence, ...unverified} = item;
    return {...unverified,...edit,stage:'drafted'};
  });
  if (remaining.size) throw Error('Batch edit targets an unknown ID: '+remaining.keys().next().value);
  for (const {template,...draft} of drafts) {
    const defaults = template === undefined ? {} : Object.hasOwn(templates,template) && templates[template];
    if (!defaults) throw Error('Unknown draft template: '+template);
    const row = {...defaults,...draft,stage:'drafted'};
    if (defaults.data && draft.data) row.data = {...defaults.data,...draft.data};
    entries.push(row);
  }
  const result = {...catalog,contentVersion:current+1,entries};
  if (!inspectCatalog(result).pass) throw Error('Batch contains conflicting IDs, invalid references or cyclic prerequisites.');
  return result;
}

export function wiki(catalog, stage = 'qualified', audience = 'public') {
  if (!['implemented','integrated','tested','reachable','qualified'].includes(stage)) throw Error('Invalid minimum wiki stage.');
  if (!['public','spoilers','developer'].includes(audience)) throw Error('Invalid wiki audience.');
  if (!inspectCatalog(catalog).pass) throw Error('Repair catalog findings before exporting.');
  const records = catalog.entries.filter(e=>stages.indexOf(e.stage) >= stages.indexOf(stage) &&
    (audience === 'developer' || !e.visibility || e.visibility === 'public' ||
      audience === 'spoilers' && e.visibility === 'spoilers')).sort((a,b)=>a.id.localeCompare(b.id,'en')).map(e=>{
    if (audience === 'developer') return e;
    const {id,kind,title,stage,description,category,asset,playerData} = e;
    return Object.fromEntries(Object.entries({id,kind,title,stage,description,category,asset,playerData})
      .filter(([,value])=>value !== undefined));
  });
  const safe = value => value.replace(/[\r\n]/g,' ').replace(/[&<>|[\]\\]/g,char=>'&#'+char.charCodeAt(0)+';');
  const lines = ['# '+safe(catalog.project)+' content', '', '| ID | Title | Stage | Description |', '| --- | --- | --- | --- |'];
  for (const e of records) lines.push('| '+[e.id,safe(e.title),e.stage,safe(e.description ?? '')].join(' | ')+' |');
  return {minimumStage:stage,entries:records.length,audience,records,markdown:lines.join('\n')+'\n'};
}
