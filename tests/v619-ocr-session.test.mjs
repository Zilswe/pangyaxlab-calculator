import test from 'node:test';
import assert from 'node:assert/strict';
import {readCachedPass, rememberPass, segmentGlyphs, setRecognitionMode} from '../docs/wind-reader/v4/hud-session-ocr.mjs';

test('session OCR keeps identical pass readings and evicts the least recently used entry',()=>{
  rememberPass('recent',{text:'229.12y',confidence:97,unused:'not retained'});
  for(let i=0;i<2047;i++) rememberPass('pass-'+i,{text:String(i),confidence:90});
  assert.deepEqual(readCachedPass('recent'),{text:'229.12y',confidence:97});
  rememberPass('new',{text:'2m',confidence:90});
  assert.equal(readCachedPass('pass-0'),null);
  assert.equal(readCachedPass('wrong-fingerprint'),null);
  assert.equal(readCachedPass(null),null);
  assert.equal(readCachedPass('recent').text,'229.12y');
});

test('session OCR reuses worker parameters only while the alphabet and PSM match',async()=>{
  const calls=[];
  const worker={setParameters:async params=>calls.push(params)};
  await setRecognitionMode(worker,'0123456789m','7',true);
  await setRecognitionMode(worker,'0123456789m','7',true);
  await setRecognitionMode(worker,'0123456789.-m','7',true);
  await setRecognitionMode(worker,'0123456789.-m','8',true);
  await setRecognitionMode(worker,'0123456789.-m','8');
  await setRecognitionMode(worker,'0123456789.-m','8',true);
  assert.deepEqual(calls.map(p=>[p.tessedit_char_whitelist,p.tessedit_pageseg_mode]),[
    ['0123456789m','7'],['0123456789.-m','7'],['0123456789.-m','8'],
    ['0123456789.-m','8'],['0123456789.-m','8'],
  ]);
});

test('numeric template segmentation retains punctuation and abstains on clipped glyphs',()=>{
  const width=28,height=16,data=new Uint8ClampedArray(width*height*4);
  const glyph=(x,y,w,h)=>{
    for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)data.set([235,235,235,255],(j*width+i)*4);
  };
  glyph(2,7,4,1); // minus
  glyph(8,2,3,10);
  glyph(13,11,2,2); // decimal point
  glyph(17,2,4,10);
  const parts=segmentGlyphs({width,height,data},'elevation');
  assert.deepEqual(parts.map(p=>p.height),[.1,1,.2,1]);
  glyph(0,2,2,4);
  assert.equal(segmentGlyphs({width,height,data},'elevation'),null);
});
