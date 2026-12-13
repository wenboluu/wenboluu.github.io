// Opt-in measurement for the local exhibition. No timer queries, extra
// renderer statistics or DOM reports on the normal path.
export function createProfile(renderer) {
  const gl=renderer.getContext();
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending=[], groups=new Map();
  renderer.info.autoReset=false;
  let firstFrame,previous=0, prior='', active=null, start=0, renderStart=0, lastFlush=0, lastScroll=-Infinity;
  const out=document.createElement('output');
  out.hidden=true;
  out.id='frame-profile';
  document.body.append(out);
  document.addEventListener('scroll',()=>{lastScroll=performance.now();},{capture:true,passive:true});
  function report(){
    const stats={firstFrame,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,gpuTimer:!!ext};
    for(const [name,rows] of groups){
      const data={frames:rows.length};
      if(name==='portrait'){
        data.peaks=rows.filter(r=>r.interval>45 || r.gpu>24).slice(0,6).map(r=>[
          Math.round(r.now-rows[0].now),Math.round(r.interval||0),Math.round(r.gpu||0),
          r.shadows,Number(r.reflect!=null)
        ]);
      }
      for(const key of ['interval','clockError','update','papers','lamp','reflect','render','cpu','gpu','calls','triangles']){
        const values=rows.map(row=>row[key]).filter(Number.isFinite).sort((a,b)=>a-b);
        if(!values.length)continue;
        const p=q=>+values[Math.floor(q*(values.length-1))].toFixed(2);
        data[key]=[p(.5),p(.95),p(1)];
        if(key==='interval')data.long=values.filter(x=>x>(name==='portrait'?45:25)).length;
        if(key==='gpu')data.samples=values.length;
      }
      for(const k of ['shadows','upload'])data[k]=rows.reduce((sum,row)=>sum+(row[k]||0),0);
      const mirrors=rows.filter(row=>row.reflect!=null);
      data.reflections=mirrors.length;
      data.both=mirrors.filter(row=>row.shadows).length;
      stats[name]=data;
    }
    out.textContent=JSON.stringify(stats);
  }
  const receiverMaps=new WeakMap();
  let query,flush;
  function collect(){
    if(!pending.length)return;
    const invalid=gl.getParameter(ext.GPU_DISJOINT_EXT);
    while(pending.length&&(invalid||gl.getQueryParameter(pending[0].query,gl.QUERY_RESULT_AVAILABLE))){
      const {query,row}=pending.shift();
      if(!invalid)row.gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(query);
    }
  }
  // A settled lamp can sleep for seconds after a shutter change. Drain the
  // last asynchronous queries without forcing any more WebGL draws.
  function finish(){
    collect();
    report();
    if(pending.length)flush=setTimeout(finish,200);
  }
  return {
    firstPaint(now){firstFrame=Math.round(now);},
    begin(now){
      collect();
      renderer.info.reset();
      start=performance.now();
      active={now,upload:0};
    },
    span(key,fn){
      const a=performance.now(), result=fn();
      if(active)active[key]=(active[key]||0)+performance.now()-a;
      return result;
    },
    sample(time){
      if(active)active.sample=time;
    },
    beforeDraw(transition,travel,shadows,receivers){
      const now=active.now;
      for(const print of receivers){
        const map=print.material.map;
        if(!map||!print.visible)continue;
        if(receiverMaps.has(map)&&receiverMaps.get(map)!==map.version)active.upload++;
        receiverMaps.set(map,map.version);
      }
      const s=transition.station;
      const name=document.documentElement.hasAttribute('data-relighting')?'relight':
        travel?(s>=1?'travel23':'travel12'):s===2?'projection':s===0?'portrait':
        now-lastScroll<180?'scroll':document.querySelector('.publication-list-item:is(:hover,:focus-within)')?'hover':'read';
      if(!groups.has(name))groups.set(name,[]);
      if(prior===name&&now-previous<1000)active.interval=now-previous;
      previous=now;prior=name;
      const rows=groups.get(name);
      const prev=rows.at(-1);
      if(travel&&prev&&active.interval&&active.sample!=null&&prev.sample!=null){
        active.clockError=Math.abs((active.sample-prev.sample)-active.interval);
      }
      if(rows.length>=600)rows.shift();
      rows.push(active);
      active.shadows=+shadows;
      if(ext&&pending.length<20){
        query=gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      }
      renderStart=performance.now();
    },
    end(){
      const now=performance.now();
      if(query){
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push({row:active,query});query=null;
      }
      active.cpu=now-start;
      active.render=now-renderStart;
      active.calls=renderer.info.render.calls;
      active.triangles=renderer.info.render.triangles;
      active=null;
      clearTimeout(flush);
      flush=setTimeout(finish,200);
      if(now-lastFlush>500){lastFlush=now;report();}
    },
    report,
  };
}
