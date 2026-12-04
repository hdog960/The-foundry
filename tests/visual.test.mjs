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

test('compact sprite grids build the same atlas and preview as explicit frame rectangles',
 {skip:!process.env.FOUNDRY_PYTHON && 'Set FOUNDRY_PYTHON to Python with Pillow.'},async()=>{
   const root = mkdtempSync(join(tmpdir(),'foundry-visual-grid-')), assets = join(root,'assets');
   try {
     mkdirSync(assets);
     execFileSync(process.env.FOUNDRY_PYTHON,['-I','-c',[
       'from PIL import Image',
       'import sys',
       'im=Image.new("RGBA",(8,4))',
       'im.putpixel((1,1),(255,0,0,255))',
       'im.putpixel((5,1),(0,0,255,255))',
       'im.save(sys.argv[1])'
     ].join('\n'),join(assets,'sprites.png')],{windowsHide:true});
     const expected = {provenance:'test fixture',
       frames:[{id:'s-0',source:'sprites.png',rect:[0,0,4,4],pivot:[2,3]},
         {id:'s-1',source:'sprites.png',rect:[4,0,4,4],pivot:[2,3]}],
       animations:[{name:'Walk s',frames:['s-0','s-1'],durationMs:120}]};
     const compact = {provenance:expected.provenance,
       frameSets:[{source:'sprites.png',cell:[4,4],pivot:[2,3],rows:['s'],count:2,
         animation:{namePrefix:'Walk ',steps:[0,1],durationMs:120}}]};
     for (const [name,manifest] of [['expected',expected],['compact',compact]]) {
       const spec = join(root,name+'.json');
       writeFileSync(spec,JSON.stringify(manifest));
       await run(['build',assets,spec,join(root,name)]);
     }
     for (const product of ['atlas.png','atlas.json','gallery.html','animation-0.png','thumbs/0.png','thumbs/1.png']) {
       assert.deepEqual(readFileSync(join(root,'expected',product)),readFileSync(join(root,'compact',product)));
     }
     const invalid = join(root,'invalid.json');
     compact.frameSets[0].animation.steps = [2];
     writeFileSync(invalid,JSON.stringify(compact));
     await assert.rejects(run(['build',assets,invalid,join(root,'invalid')]),/frame set animation/i);
   } finally { rmSync(root,{recursive:true,force:true}); }
 });

test('visual inventory identifies a mislabeled raster and reports exact duplicate sources',
 {skip:!process.env.FOUNDRY_PYTHON && 'Set FOUNDRY_PYTHON to Python with Pillow.'},async()=>{
   const root = mkdtempSync(join(tmpdir(),'foundry-visual-inventory-'));
   try {
     const png = join(root,'icon.png');
     execFileSync(process.env.FOUNDRY_PYTHON,['-I','-c',
       'from PIL import Image; import sys; Image.new("RGBA",(4,4),(10,20,30,255)).save(sys.argv[1])',png],{windowsHide:true});
     writeFileSync(join(root,'copy.jpg'),readFileSync(png));
     const result = await run(['inventory',root]);
     assert.deepEqual(result.duplicateGroups,[['copy.jpg','icon.png']]);
     assert.deepEqual(result.assets.find(item=>item.source==='copy.jpg').issues,['format-mismatch:extension-jpeg-content-png']);
     assert.deepEqual(result.assets.find(item=>item.source==='icon.png').issues,[]);
   } finally { rmSync(root,{recursive:true,force:true}); }
 });

test('PCM inspection detects clipping, normalizes a fresh copy and rejects declared audio beyond file size',
 {skip:!process.env.FOUNDRY_PYTHON && 'Set FOUNDRY_PYTHON to Python with Pillow.'},async()=>{
   const root = mkdtempSync(join(tmpdir(),'foundry-visual-audio-'));
   try {
     const audio = join(root,'source.wav'), output = join(root,'normalized.wav');
     execFileSync(process.env.FOUNDRY_PYTHON,['-I','-c',[
       'import struct, sys, wave',
       'with wave.open(sys.argv[1], "wb") as dst:',
       '    dst.setparams((1, 2, 8000, 0, "NONE", "not compressed"))',
       '    dst.writeframes(struct.pack("<hhhh", -32768, 0, 32767, 600))'
     ].join('\n'),audio],{windowsHide:true});
     const original = readFileSync(audio);
     const result = await run(['audio',audio,output]);
     assert.equal(result.clippedSamples,2);
     assert.equal(result.loopBoundaryDelta,33368);
     assert.ok(result.gain < 1);
     const normalized = await run(['audio',output]);
     assert.equal(normalized.clippedSamples,0);
     assert.ok(normalized.peak > 29000 && normalized.peak < 30000);
     assert.deepEqual(readFileSync(audio),original);
     const corrupt = Buffer.from(original);
     corrupt.writeUInt32LE(0x1000,4);
     corrupt.writeUInt32LE(0x1000,40);
     const malformed = join(root,'malformed.wav');
     writeFileSync(malformed,corrupt);
     await assert.rejects(run(['audio',malformed]),/Declared PCM exceeds input size/);
   } finally { rmSync(root,{recursive:true,force:true}); }
 });
