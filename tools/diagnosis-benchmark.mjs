import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

const [repo,reportPath] = process.argv.slice(2);
if (!repo || !reportPath) throw Error('Use: node tools/diagnosis-benchmark.mjs <before-worktree> <debug-package.json>');
const start = performance.now();
const candidates=['game.js','styles.css','docs/04-PROTECTED-SYSTEMS.md','docs/06-MANUAL-DEVELOPMENT-PROTOCOL.md'];
const baseline=candidates.map(path=>{
  const blob=execFileSync('git',['-C',repo,'show','HEAD:'+path],{windowsHide:true,timeout:5000,maxBuffer:2*1024*1024});
  return {path,bytes:blob.length};
});
const baselineMs=performance.now()-start;
const report=readFileSync(reportPath);
const checked=JSON.parse(report);
if (checked.revision !== '048de9b39048c506fd26050553718db346e12bf1' || checked.knownDefect !== 'D-01')
  throw Error('Supply the committed FoldFarer D-01 defect package.');
const fullBytes=baseline.reduce((sum,p)=>sum+p.bytes,0);
console.log(JSON.stringify({formatVersion:1,revision:checked.revision,scenario:checked.scenario,
  baseline:{method:'read complete affected sources and project authority files to start manual investigation',
    files:baseline,bytes:fullBytes,readElapsedMs:Number(baselineMs.toFixed(2))},
  foundry:{method:'open compact reproduction and triage package',bytes:report.length},
  scope:'Initial diagnosis input sizes. Actual analysis time, token use and output quality parity are not measured.'},null,2));
