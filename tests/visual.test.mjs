import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../packages/visual/cli.mjs';

test('raster pipeline preserves source, aligns pivots and reports changed pixels',
 {skip:!process.env.FOUNDRY_PYTHON && 'Set FOUNDRY_PYTHON to Python with Pillow.'},async()=>{
   const root = mkdtempSync(join(tmpdir(),'foundry-visual-')), assets = join(root,'assets');
   try {
     mkdirSync(assets);
     const first = join(assets,'sprite.png'), second = join(assets,'second.png');
     execFileSync(process.env.FOUNDRY_PYTHON,['-I','-c',[
       'from PIL import Image',
       'import sys',
       'im=Image.new("RGBA",(4,4))',
       'im.putpixel((2,2),(255,0,0,255))',
       'im.save(sys.argv[1])',
       'im.putpixel((2,2),(0,0,255,255))',
       'im.save(sys.argv[2])'
     ].join('\n'),first,second],{windowsHide:true});
     const source = readFileSync(first), manifest = join(root,'manifest.json'), output = join(root,'gallery');
     writeFileSync(manifest,JSON.stringify({scale:2,provenance:'test fixture',
       frames:[{id:'first',source:'sprite.png',pivot:[2,3]},{id:'next',source:'second.png',pivot:[2,3]}],
       animations:[{name:'test',frames:['first','next']}]}));
     const result = await run(['build',assets,manifest,output]);
     assert.equal(result.animations,1);
     assert.equal(result.issues,0);
     const metadata = JSON.parse(readFileSync(join(output,'atlas.json'),'utf8'));
     assert.deepEqual(metadata.frames[0].pivot,[0,2]);
     assert.deepEqual(readFileSync(first), source);
     await assert.rejects(run(['build',assets,manifest,output]));
     assert.equal((await run(['diff',first,second])).changedPixels,1);
     assert.equal((await run(['diff',first,first])).pass,true);
   } finally { rmSync(root,{recursive:true,force:true}); }
 });
