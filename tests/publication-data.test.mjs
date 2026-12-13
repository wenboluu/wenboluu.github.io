import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PUBLICATIONS,publicationGroups} from '../publications.js';
import {researchWorks,figureLayout} from '../research-figures.js';
test('print layout keeps source detail and crops inside the original panels',()=>{
  const originals=[[1536,1024],[2304,933],[2304,829],[2200,1042],[702,209],[2200,1008],[1636,1073]];
  const studies=[[1600,800],[2304,933],[2304,829],[2200,1042],[1550,775],[2200,1008],[1710,967]];
  for(const [concept,sizes] of [[false,originals],[true,studies]]){
    for(const [i,work] of researchWorks(undefined,concept).entries()){
      const [w,h]=sizes[i];
      assert.ok(fs.existsSync(new URL('../'+work.src,import.meta.url)));
      const print=figureLayout(work,w,h);
      assert.equal(print.width,2*print.height);
      assert.ok(print.width>=Math.min(1280,w));
      for(const [x,y,cw,ch,dx,dy] of print.cells){
        assert.ok(x>=0&&y>=0&&x+cw<=w&&y+ch<=h);
        assert.ok(dx>=0&&dy>=0&&dx+cw<=print.width&&dy+ch<=print.height);
      }
    }
  }
});
test('the architecture diagrams and restored overviews remain complete in both views',()=>{
  const selected={
    toma:['toma-architecture.png',2304,933],
    hilberta:['hilberta-pipeline.png',2304,829],
    directwam:['directwam-display.jpg',2200,1042],
    raptb:['raptb-display.jpg',2200,1008],
  };
  for(const study of [true,false]){
    for(const [id,[file,w,h]] of Object.entries(selected)){
      const work=researchWorks(undefined,study).find(p=>p.id===id);
      assert.equal(work.src.split('/').at(-1),file);
      assert.deepEqual(figureLayout(work,w,h).cells,[[0,0,w,h,0,Math.floor((w/2-h)/2)]]);
    }
  }
});
test('the preview keeps the publication links and compares real policy inputs',()=>{
  const original=researchWorks(), studies=researchWorks(undefined,true);
  assert.deepEqual(studies.map(p=>p.url),original.map(p=>p.url));
  assert.deepEqual(studies.map(p=>p.summary),original.map(p=>p.summary));
  assert.equal(original[0].src,'./data/publications/images/proprio.jpg');
  assert.match(studies[0].src,/proprio-shirt\.jpg$/);
  assert.match(studies[0].alt,/end-effector pose input.*vision alone/i);
  assert.doesNotMatch(studies[0].summary,/joint positions/i);
  assert.ok(studies.every(p=>p.summary.length<=50&&!/[\r\n]/.test(p.summary)));
});
test('every paper has a static preview, with featured works first and no duplicates',()=>{
  const works=researchWorks();
  assert.deepEqual(works.slice(0,3).map(p=>p.id),['proprio','toma','hilberta']);
  assert.deepEqual(works.map(p=>p.id).sort(),PUBLICATIONS.map(p=>p.id).sort());
  for(const p of works){
    assert.ok(p.alt&&p.summary);
    assert.ok(fs.existsSync(new URL('../'+p.src,import.meta.url)));
  }
  const extra={id:'test',title:'New paper',image:'new.jpg'};
  assert.equal(researchWorks([...PUBLICATIONS,extra]).at(-1).alt,extra.title);
});
test('publication catalogue keeps works unique, grouped and backed by real local figures',()=>{
 assert.equal(new Set(PUBLICATIONS.map(p=>p.id)).size,PUBLICATIONS.length);
 assert.equal(publicationGroups('all').flatMap(g=>g.items).length,PUBLICATIONS.length);
 assert.ok(publicationGroups('selected').flatMap(g=>g.items).every(p=>p.selected));
 const years=publicationGroups().map(g=>g.year);assert.deepEqual(years,[...years].sort((a,b)=>b-a));
 for(const p of PUBLICATIONS){assert.match(p.url,/^https:\/\//);assert.ok(fs.existsSync(new URL('../data/publications/images/'+p.image,import.meta.url)));}
});
