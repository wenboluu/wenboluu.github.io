// Both paper sizes show the same 2:3 region. Coordinates refer to the
// original, correctly oriented image, even for landscape photographs.
export function photoCrop(story,width,height){
  const panel=story.photo ? null : story.panel;
  const w=Number.isInteger(panel) ? width/4 : width;
  const origin=Number.isInteger(panel) ? panel*w : 0;
  const [x,y]=story.focus||[.5,.5];
  const cropW=Math.min(w,height*2/3),cropH=Math.min(height,w*3/2);
  const start=(length,span,focus)=>Math.max(0,Math.min(length-span,length*focus-span/2));
  return [origin+start(w,cropW,x),start(height,cropH,y),cropW,cropH];
}

// Decode only a couple of images at once. Tapping a print moves that
// request ahead of pending thumbnails. Completed originals are released
// after the caller paints its small canvas or current display sheet.
export function photoQueue(load){
  const pending=new Map(),waiting=[];
  let active=0;
  function next(){
    while(active<2&&waiting.length){
      const task=waiting.shift();
      active++;
      Promise.resolve().then(()=>load(task.path)).then(task.resolve,task.reject).finally(()=>{
        active--;pending.delete(task.path);next();
      });
    }
  }
  return function request(path,priority=false){
    let task=pending.get(path);
    if(!task){
      task={path};
      task.promise=new Promise((resolve,reject)=>Object.assign(task,{resolve,reject}));
      pending.set(path,task);waiting.push(task);
    }
    const index=waiting.indexOf(task);
    if(priority&&index>0)waiting.unshift(...waiting.splice(index,1));
    next();
    return task.promise;
  };
}
