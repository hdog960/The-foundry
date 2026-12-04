import ts from 'typescript';
import { posix as path } from 'node:path';
import { isBuiltin } from 'node:module';
import { blobs } from '../core/snapshot.mjs';

export function diagnose(snap, prefix = '') {
  const findings = [], skipped = [], edges = new Map(), files = [];
  let bytes = 0, suppressed = 0;
  function record(rule, file, line, confidence, severity, detail) {
    if (findings.length < 500) findings.push({rule,file,line,confidence,severity,detail});
    else suppressed++;
  }
  for (const [name, meta] of snap.files) {
    if (prefix && !(name === prefix || name.startsWith(prefix + '/'))) continue;
    if (!/\.(?:[cm]?[jt]sx?|html?|json)$/i.test(name) || /(?:^|\/)(?:package-lock\.json|[^/]+\.min\.js)$/.test(name)) continue;
    if (meta.size > 2*1024*1024 || bytes + meta.size > 22*1024*1024) { skipped.push(name); continue; }
    bytes += meta.size; files.push(name);
  }
  if (!files.length) throw Error('No supported files in selected scope.');
  const data = blobs(snap,files);
  const manifests = new Map();
  function dependencies(file) {
    let dir = path.dirname(file);
    for (;;) {
      const pkg = path.join(dir,'package.json');
      if (snap.files.has(pkg)) {
        if (!manifests.has(pkg)) {
          let names = null;
          if (snap.files.get(pkg).size <= 1024*1024) try {
            const p = JSON.parse(data.get(pkg) ?? blobs(snap,[pkg]).get(pkg));
            names = new Set([p.name,...Object.keys(p.dependencies ?? {}),...Object.keys(p.devDependencies ?? {}),...Object.keys(p.peerDependencies ?? {}),...Object.keys(p.optionalDependencies ?? {})]);
          } catch { /* Invalid manifests have no usable dependency evidence. */ }
          manifests.set(pkg,names);
        }
        return manifests.get(pkg);
      }
      if (dir === '.') return null;
      dir = path.dirname(dir);
    }
  }
  function reference(file,line,spec,html,runtime = true) {
    if (!spec || /^(?:[a-z]+:|\/\/|#)/i.test(spec) || spec.includes('\\')) return;
    if (!html && !spec.startsWith('.') && !spec.startsWith('/')) {
      const name = spec.startsWith('@') ? spec.split('/').slice(0,2).join('/') : spec.split('/')[0];
      const deps = dependencies(file);
      if (deps && !deps.has(name) && !isBuiltin(spec)) record('undeclared-import',file,line,'candidate','P2','Check package declaration, alias or workspace resolution.');
      return;
    }
    const value = spec.split(/[?#]/)[0];
    if (!value) return;
    const base = path.normalize(value.startsWith('/') ? value.slice(1) : path.join(path.dirname(file),value));
    const options = html ? [base,path.join(base,'index.html')] : [base,...['.js','.ts','.tsx','.jsx','.mjs','.cjs','.json'].flatMap(e => [base+e,path.join(base,'index'+e)]),base.replace(/\.js$/,'.ts')];
    const found = options.find(p => snap.files.has(p));
    if (!found) record(html?'missing-page-resource':'unresolved-import',file,line,'candidate','P2','Target absent from committed tree under default path resolution.');
    else if (!html && runtime) edges.get(file).set(found,line);
  }
  for (const [name, source] of data) {
    if (/\.(?:json)$/.test(name)) {
      // tsconfig and jsconfig accept comments and trailing commas.
      if (!/(?:^|\/)(?:tsconfig|jsconfig)(?:\.[^/]*)?\.json$/.test(name)) try {JSON.parse(source);} catch {record('invalid-json',name,1,'confirmed','P2','JSON parser rejected this file.');}
      continue;
    }
    if (/\.html?$/.test(name)) {
      // Consume inline script bodies only on script tags.
      const html = source.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi,(_,a,b,c)=>a+b.replace(/[^\n]/g,' ')+c);
      const open = /<!--[\s\S]*?-->|<(script|img|link|audio|source)\b([^>]*?)>/gi;
      for (const m of html.matchAll(open)) if (m[1]) {
        const attr = /\s(?:src|href)\s*=\s*(["'])(.*?)\1/i.exec(m[2]);
        if (attr) reference(name,1+html.slice(0,m.index).split('\n').length-1,attr[2],true);
      }
      continue;
    }
    const ast = ts.createSourceFile(name,source,ts.ScriptTarget.Latest,false);
    const line = n => ast.getLineAndCharacterOfPosition(n).line + 1;
    for (const d of ast.parseDiagnostics) record('syntax',name,line(d.start ?? 0),'confirmed','P1','TypeScript parser TS'+d.code);
    edges.set(name,new Map());
    const stack = [ast];
    while (stack.length) {
      const node = stack.pop();
      let spec = node.moduleSpecifier;
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) spec = node.arguments[0];
      if (spec && ts.isStringLiteralLike(spec)) {
        const typeOnly = node.isTypeOnly || node.importClause?.isTypeOnly;
        reference(name,line(spec.getStart(ast)),spec.text,false,!typeOnly);
      }
      ts.forEachChild(node,child => {stack.push(child);});
    }
    const secret = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:ghp_|github_pat_)[A-Za-z0-9_]{30,}/g;
    for (const m of source.matchAll(secret)) record('credential-pattern',name,line(m.index),'candidate','P1','Review privately. Matched value suppressed.');
  }
  // Iterative DFS avoids exhausting the JS stack on long import chains.
  const state = new Map();
  for (const file of edges.keys()) {
    if (state.has(file)) continue;
    state.set(file,1);
    const stack = [[file,edges.get(file).keys()]];
    while (stack.length) {
      const [current,iter] = stack.at(-1);
      const {value:next,done} = iter.next();
      if (done) {state.set(current,2);stack.pop();continue;}
      if (!edges.has(next)) continue;
      if (state.get(next) === 1) record('import-cycle',current,edges.get(current).get(next),'candidate','P3','Back edge to '+next);
      if (!state.has(next)) {state.set(next,1);stack.push([next,edges.get(next).keys()]);}
    }
  }
  return {formatVersion:1,sha:snap.sha,prefix,scanned:files.length,bytes,skipped,suppressed,findings,
    completeWithinLimits:skipped.length === 0 && suppressed === 0,
    coverage:'Static parse and conventional import/resource checks. Semantic type checking and browser execution are separate gates.'};
}
