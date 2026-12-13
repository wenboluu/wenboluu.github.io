// Millimetre-like layout within the physical mount. All text stays inside it.
export function paperMount(aspect) {
  const imageHeight=Math.max(1.12,Math.min(1.97,2.82/aspect));
  const height=imageHeight+1.02;
  return {width:3.08,height,imageHeight,imageY:.40,captionY:-height/2+.44,captionHeight:.80};
}
export function wrapCaption(text,measure,width,maxLines=3){
  const words=text.split(/\s+/),lines=[];let line='';
  for(const word of words){
    const next=line?line+' '+word:word;
    if(line&&measure(next)>width){lines.push(line);line=word;}else line=next;
  }
  if(line)lines.push(line);
  // Shortening is a measured fallback; the complete title remains in the DOM.
  if(lines.length>maxLines){
    lines.length=maxLines;let last=lines.at(-1);
    while(last&&measure(last+'…')>width)last=last.slice(0,-1);
    lines[maxLines-1]=last.replace(/[ ,:;–-]+$/,'')+'…';
  }
  return lines;
}
// Analytic critically damped spring. Re-targeting keeps both position and
// velocity, including when the visitor crosses several catalogue rows quickly.
export function springValue(value,velocity,target,dt,frequency=14){
  const t=Math.min(.05,Math.max(0,dt)),offset=value-target,carry=velocity+frequency*offset,e=Math.exp(-frequency*t);
  return [target+(offset+carry*t)*e,(velocity-frequency*carry*t)*e];
}
