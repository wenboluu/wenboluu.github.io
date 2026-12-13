import test from 'node:test';
import assert from 'node:assert/strict';
import {PUBLICATIONS} from '../publications.js';
import {researchWorks} from '../research-figures.js';

const byId = new Map(researchWorks(undefined, true).map(work => [work.id, work]));

test('the reading list uses the conference records for the two revised ICML papers', () => {
  const records = {hilberta: 'zheng26m', raptb: 'wang26fi'};
  for (const [id, key] of Object.entries(records)) {
    const work = byId.get(id);
    assert.equal(work.url, `https://proceedings.mlr.press/v306/${key}.html`);
    assert.equal(work.authorNames.at(-1), 'Shenji Wan');
    assert.equal(work.authors.split(', ').at(-1), 'Shengjie Wang');
  }
});

test('complete bylines survive compact rendering and equal credits stay visible', () => {
  for (const {authorNames, authors, equalContributors} of PUBLICATIONS) {
    assert.ok(authorNames.includes('Wenbo Lu'));
    assert.equal(authorNames.length, new Set(authorNames).size);
    assert.ok(!authorNames.includes('et al.'));
    assert.ok(authors.includes('Wenbo Lu'));
    assert.equal(authors.endsWith('et al.'), authorNames.length > 4);
    for (const name of equalContributors) {
      assert.ok(authorNames.includes(name));
      assert.ok(authors.split(', ').includes(name));
    }
  }
  assert.equal(byId.get('directwam').authorNames.length, 7);
  assert.equal(byId.get('proprio').authorNames.length, 13);
  assert.deepEqual(byId.get('proprio').equalContributors, ['Juntu Zhao', 'Wenbo Lu']);
  assert.deepEqual(byId.get('hilberta').equalContributors, ['Shaoyi Zheng', 'Wenbo Lu']);
  assert.deepEqual(byId.get('toma').equalContributors, ['Wenbo Lu', 'Shaoyi Zheng']);
});
