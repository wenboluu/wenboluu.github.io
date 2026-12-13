// Reversible horizontal differences in half-float bit patterns. Grouping
// equal byte positions together lets gzip find repeated high bytes.
export function packTable(raw) {
  const packed=Buffer.alloc(raw.length);
  for(let i=0;i<raw.length;i+=2){
    const delta=raw.readUInt16LE(i)-(i%512>=8 ? raw.readUInt16LE(i-8) : 0);
    const j=(i%8)*(raw.length/8)+(i>>3);
    packed[j]=delta;
    packed[j+raw.length/8]=delta>>8;
  }
  return packed.toString('base64');
}

export function unpackTable(base64) {
  const bytes=atob(base64), stride=bytes.length/8;
  const values=new Uint16Array(bytes.length/2);
  for(let i=0;i<values.length;i++){
    const j=(i%4)*2*stride+(i>>2);
    values[i]=(bytes.charCodeAt(j)|(bytes.charCodeAt(j+stride)<<8))+(i%256>=4 ? values[i-4] : 0);
  }
  return values;
}
