import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PUBLICATIONS} from '../publications.js';
import {LIFE_STORIES} from '../life-stories.js';
import {render} from '../static-content.mjs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');

test('static reading copy is current with the interactive content',()=>{
  assert.ok(render(html)===html,'Run node static-content.mjs after updating photos or papers');
  for(const work of PUBLICATIONS)assert.ok(html.includes('href="'+work.url+'"'));
  for(const story of LIFE_STORIES)assert.ok(html.includes('src="'+story.photo+'"'));
  for(const id of ['home','publications','contact','research','life','about']){
    assert.equal(html.split('id="'+id+'"').length,2);
  }
});
test('article metadata includes every author, including compacted bylines',()=>{
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1])['@graph'];
  const owner=graph.find(row=>row['@type']==='Person');
  assert.equal(owner.name,'Wenbo Lu');
  for(const work of PUBLICATIONS){
    const data=graph.find(node=>node.url===work.url);
    assert.equal(data['@type'],'ScholarlyArticle');
    assert.equal(data.headline,work.title);
    assert.deepEqual(data.author.map(a=>a['@id']===owner['@id']?owner.name:a.name),work.authorNames);
  }
});
