// Compare two static directories with the same transfer budget. Precompress
// before listening so the CPU cost of gzip is never charged to a visitor.
import {readFileSync,readdirSync} from 'node:fs';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import {createServer} from 'node:http';
import {extname,join} from 'node:path';
const types={'.css':'text/css','.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.bin':'application/octet-stream','.geojson':'application/json'};
const files=new Map();
function add(url,file){
  const ext=extname(file);
  if(!types[ext])return;
  const raw=readFileSync(file);
  const gzip=['.html','.js','.css','.svg','.bin'].includes(ext)?gzipSync(raw,{level:6}):null;
  const br=gzip?brotliCompressSync(raw,{params:{[constants.BROTLI_PARAM_QUALITY]:9}}):null;
  files.set(url,{raw,gzip,br,type:types[ext]});
}
for(const [url,dir] of [['/', 'preview'],['/old/',process.argv[2]]]){
  if(!dir)continue;
  for(const file of readdirSync(dir,{recursive:true}))add(url+file,join(dir,file));
}
add('/bench.html','tools/bench.html');
const rate=20e6/8000, latency=35;
let tail=0;
createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  const key=path.replace(/^\/raw\//,'/').replace(/\/$/,'/index.html');
  const file=files.get(key);
  if(!file){res.writeHead(404);res.end();return;}
  const gzip=file.gzip && !path.startsWith('/raw/') && req.headers['accept-encoding']?.includes('gzip');
  const br=process.argv[4]==='br' && gzip && req.headers['accept-encoding'].includes('br');
  const data=br?file.br:gzip?file.gzip:file.raw;
  res.setHeader('Content-Type',file.type);
  res.setHeader('Cache-Control','no-store');
  if(gzip)res.setHeader('Content-Encoding',br?'br':'gzip');
  res.setHeader('Content-Length',data.length);
  // One serialized link, shared among concurrent requests. Absolute deadlines
  // avoid compounding timer overshoot for every packet.
  let offset=0;
  function send(){
    if(res.destroyed)return;
    const packet=data.subarray(offset,offset+16384);
    offset+=packet.length;
    const now=performance.now();
    tail=Math.max(now,tail)+packet.length/rate;
    setTimeout(()=>{
      if(offset===data.length)res.end(packet);
      else {res.write(packet);send();}
    },Math.max(0,tail-now));
  }
  setTimeout(send,latency);
}).listen(Number(process.argv[3] || 4188),'127.0.0.1');
