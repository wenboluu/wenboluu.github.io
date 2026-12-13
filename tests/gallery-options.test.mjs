import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryOptions} from '../gallery-options.js';

test('clean links open the approved exhibition, including shared photos and blue hour',()=>{
  const approved=galleryOptions('?show=projection&figures=concept&scroll=native&light=screening');
  for(const query of ['','?theme=dusk','?photo=seattle-rainier']){
    assert.deepEqual(galleryOptions(query),approved);
  }
  assert.deepEqual(approved,{papers:'list',project:true,concept:true,nativeScroll:true,screening:true});
});

test('study flags keep previous layouts available without loading them by default',()=>{
  for(const mode of ['column','lift','stack','folio','desk']){
    assert.equal(galleryOptions('?papers='+mode).project,false);
  }
  const previous=galleryOptions('?show=map&figures=source&scroll=webgl&light=daylight');
  assert.deepEqual(previous,{papers:'list',project:false,concept:false,nativeScroll:false,screening:false});
});
