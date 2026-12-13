import test from 'node:test';
import assert from 'node:assert/strict';
import {layout,DEPTH,WIDTH} from '../projection-layout.js';

test('phone relief clears the caption and the bottom playback controls',()=>{
  for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[690,775],[568,320],[667,375],[720,415]]){
    const f=1.02*w;
    const {near,horizon,center,depth,tilt,screenDepth,boardY}=layout(w,h,f);
    const rise=Math.sin(tilt)*DEPTH/2;
    const bottom=horizon+((center-horizon)*depth+rise*f/h)/near;
    const top=horizon+((center-horizon)*depth-rise*f/h)/(2*depth-near);
    const photoBottom=.127+(.644-.127)*.875;
    const labelHeight=h<510?48:h<735?60:72;
    assert.ok((top-photoBottom)*h>=labelHeight,`caption touches map at ${w}×${h}`);
    assert.ok((1-bottom)*h>=47-1e-6,`map touches controls at ${w}×${h}`);
    assert.ok(tilt>0&&boardY>rise&&screenDepth>depth+DEPTH/2);
    assert.ok(WIDTH*f/w/near>.46);
  }
});
