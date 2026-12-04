import ts from 'typescript';
import { posix as path } from 'node:path';
import { blobs } from '../core/snapshot.mjs';

function lineAt(text,index) { return 1+text.slice(0,index).split('\n').length-1; }
const relevant = /\.(?:[cm]?[jt]sx?|html?|css|json|ya?ml)$/i;
const keyLike = /(?:\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bsk-(?:proj-)?[A-Za-z0-9_-]{25,}\b|\bxox[baprs]-[A-Za-z0-9-]{15,}\b)/g;
const placeholder = /^\/\/[ \t]*(?:TODO|FIXME|HACK|XXX)(?:[^A-Za-z]|$)/;
const history = /(?:^|\/)(?:tests?|tools?|scripts?|docs?|fixtures|examples|vendor|benchmarks?)\//i;

export function inspectContracts(snap,prefix = '') {
  const input = [...snap.files].filter(([name])=>relevant.test(name) &&
    !/(?:package-lock\.json|\.min\.js)$/i.test(name) && (!prefix || name===prefix || name.startsWith(prefix+'/')));
  let bytes=0, suppressed=0;
  const findings=[], skipped=[], writers=new Map(), modules=new Set(), references=new Set();
  const sources = blobs(snap,input.flatMap(([name,record])=>{
    if (record.size > 2*1024*1024 || bytes+record.size > 20*1024*1024) {skipped.push(name);return [];}
    bytes+=record.size;return [name];
  }));
  function report(rule,file,line,detail,severity='P2',confidence='candidate') {
    if (findings.length>=500) {suppressed++;return;}
    findings.push({rule,file,line,detail,severity,confidence});
  }
  function checkResource(file,spec,line) {
    if (/^(?:[a-z]+:|\/\/|#)/i.test(spec)) return;
    const target = spec.split(/[?#]/)[0];
    if (!target) return;
    const key=path.normalize(target.startsWith('/')?target.slice(1):path.join(path.dirname(file),target));
    if (!snap.files.has(key)) report('resource-path',file,line,'Resource path is absent under the default committed layout.');
  }
  for (const [file,text] of sources) {
    if (/\.css$/i.test(file)) {
      const css=text.replace(/\/\*[\s\S]*?\*\//g,value=>value.replace(/[^\n]/g,' '));
      for (const match of css.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi))
        checkResource(file,match[1]??match[2]??match[3],lineAt(css,match.index));
    }
    if (/\.html?$/i.test(file)) {
      const html=text.replace(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi,
        (value,start,body,end)=>start ? start+body.replace(/[^\n]/g,' ')+end : value.replace(/[^\n]/g,' '));
      const ids=new Set();
      for (const tag of html.matchAll(/<[\w:-]+\b[^>]*>/g)) {
        const id=/\sid=(?:"([^"]+)"|'([^']+)')/i.exec(tag[0]);
        if (id) {
          const key=id[1]??id[2];
          if (ids.has(key)) report('duplicate-element-id',file,lineAt(html,tag.index),'Element identifier repeats in the same HTML file.');
          ids.add(key);
        }
        if (tag[0].toLowerCase().startsWith('<script')) {
          const src=/\ssrc=(?:"([^"]+)"|'([^']+)')/i.exec(tag[0]);
          if (src) references.add(path.normalize(path.join(path.dirname(file),(src[1]??src[2]).split(/[?#]/)[0])));
        }
      }
    }
    if (/\.(?:[cm]?[jt]sx?)$/i.test(file)) {
      const scanningRuntime = !history.test(file);
      const ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
      if (scanningRuntime && ts.isExternalModule(ast)) modules.add(file);
      const walk=[ast],comments=new Set();
      while (walk.length) {
        const node=walk.pop();
        if (ts.isStatement(node)) for (const c of ts.getLeadingCommentRanges(text,node.pos) ?? []) {
          if (c.kind===ts.SyntaxKind.SingleLineCommentTrivia && !comments.has(c.pos) && placeholder.test(text.slice(c.pos,c.end))) {
            comments.add(c.pos);report('unresolved-placeholder',file,lineAt(text,c.pos),'Review tracked implementation placeholder.','P3');
          }
        }
        let spec=node.moduleSpecifier;
        if (ts.isCallExpression(node) && (node.expression.kind===ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(node.expression) && node.expression.text==='require'))) spec=node.arguments[0];
        if (spec && ts.isStringLiteralLike(spec) && spec.text.startsWith('.')) {
          const module=path.normalize(path.join(path.dirname(file),spec.text));
          references.add(module);references.add(module.replace(/\.js$/,'.ts'));
          if (!path.extname(module)) for (const ext of ['js','ts','mjs','cjs','jsx','tsx']) references.add(module+'.'+ext);
        }
        if (scanningRuntime && ts.isDebuggerStatement(node))
          report('debugger-statement',file,lineAt(text,node.getStart(ast)),'Review release build handling of debugger statements.','P2');
        if (scanningRuntime && ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
            node.expression.getText(ast)==='localStorage.setItem' && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
          const k=node.arguments[0].text;
          if (!writers.has(k)) writers.set(k,new Map());
          writers.get(k).set(file,lineAt(text,node.getStart(ast)));
        }
        ts.forEachChild(node,child=>{walk.push(child);});
      }
    }
    if (/(?:package\.json|\.github\/workflows\/.+\.ya?ml)$/i.test(file)) {
      for (const hit of text.matchAll(/(?:\bNODE_TLS_REJECT_UNAUTHORIZED\s*[:=]\s*['"]?0\b|\bstrict-ssl\s*[:=]\s*false\b|^\s*permissions\s*:\s*write-all\s*$)/gm))
        report('unsafe-configuration',file,lineAt(text,hit.index),'Review transport verification or workflow permissions.', 'P1');
    }
    for (const match of text.matchAll(keyLike)) if (!history.test(file))
      report('credential-pattern',file,lineAt(text,match.index),'Review privately. Matched value suppressed.','P1');
  }
  for (const writes of writers.values()) {
    if (writes.size < 2) continue;
    for (const [file,line] of writes) report('multiple-save-writers',file,line,
      'Multiple committed modules write the same literal storage key. Review active runtime ownership.');
  }
  if (references.size && !prefix) for (const file of modules) {
    if (!references.has(file) && !/(?:^|\/)(?:index|main|app|sw|worker)\.[^.]+$/i.test(file))
      report('unreferenced-module',file,1,'No incoming static reference in the scanned scope. Check external and dynamic entrypoints.','P3');
  }
  return {formatVersion:1,sha:snap.sha,scanned:sources.size,skipped,suppressed,findings,
    completeWithinLimits:!skipped.length && !suppressed};
}
