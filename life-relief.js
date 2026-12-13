import * as THREE from 'three';
import {mapPoint,clipMapRing} from './life-stories.js?v=6';

export function surface(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);parent.add(mesh);
  return mesh;
}

export function canvasTexture(w,h,draw){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(canvas);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  return t;
}

// The studio's directional shadow frusta primarily cover the arm. Keep a
// layer of soft occlusion directly below each print, including in the far room.
export function contact(parent,w,h,y,blur,opacity,radius=0){
  const margin=blur*3, width=w+2*margin,height=h+2*margin;
  const scale=Math.min(1200/width,1200/height,10/blur);
  const shadow=canvasTexture(Math.ceil(width*scale),Math.ceil(height*scale),(c,sw,sh)=>{
    c.scale(sw/width,sh/height);
    c.fillStyle='#253338';c.shadowColor='#253338';
    c.shadowBlur=blur*scale;c.shadowOffsetY=blur*scale*.6;c.shadowOffsetX=blur*scale*.35;
    c.beginPath();c.roundRect(margin,margin,w,h,radius);c.fill();
  });
  const layer=surface(parent,new THREE.PlaneGeometry(width,height),
    new THREE.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false,toneMapped:false,opacity}),0,y);
  layer.rotation.x=-Math.PI/2;
  return layer;
}

export function plate(w,h,r,depth,bevel=0){
  const a=w/2,b=h/2,s=new THREE.Shape();
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
  s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
  s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
  const g=depth?new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3}):new THREE.ShapeGeometry(s);
  const p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5);
  return g.rotateX(-Math.PI/2);
}

export function makeRelief(board,geography,sunlit){
  const grain=canvasTexture(256,256,c=>{
    const data=c.createImageData(256,256);let seed=731;
    for(let i=0;i<data.data.length;i+=4){
      seed=(seed*1664525+1013904223)>>>0;
      const v=154+(seed>>>25);data.data.set([v,v,v,255],i);
    }
    c.putImageData(data,0,0);
  });
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(5,3);
  const matte=(color,bumpScale=.001)=>sunlit(new THREE.MeshStandardMaterial({
    color,roughness:.75,bumpMap:grain,bumpScale,envMapIntensity:.86
  }));
  contact(board,6.57,3.59,.002,.24,.32,.14);
  contact(board,6.57,3.59,.003,.066,.56,.14);
  surface(board,plate(6.54,3.56,.14,.045,.01),matte(0x9b9e9d),0,.011);
  surface(board,plate(6.54,3.56,.14,.10,.018),matte(0xfffaed),0,.072);

  const shapes=[],coast=new Path2D();
  for(const feature of geography.features){
    const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
    for(const polygon of polygons){
      const rings=polygon.map(clipMapRing);
      if(!rings[0]?.length)continue;
      const paths=rings.filter(r=>r.length>=4).map(ring=>ring.map(([lon,lat])=>{
        const [x,z]=mapPoint(lon,lat);
        return new THREE.Vector2(x,.35-z);
      }));
      if(Math.abs(THREE.ShapeUtils.area(paths[0]))<.000001)continue;
      const shape=new THREE.Shape(paths[0]);
      for(const ring of paths.slice(1))shape.holes.push(new THREE.Path(ring));
      shapes.push(shape);
      for(const ring of paths){
        coast.moveTo(ring[0].x,-ring[0].y);
        for(const p of ring.slice(1))coast.lineTo(p.x,-p.y);
        coast.closePath();
      }
    }
  }
  // Coastline and its ambient occlusion share one projection. Baking just
  // the occlusion and graticule keeps subpixel coastlines stable in motion.
  const seaMap=canvasTexture(2048,1080,(c,w,h)=>{
    const tint=c.createLinearGradient(0,0,w,h);
    tint.addColorStop(0,'#b8cdce');tint.addColorStop(.65,'#d9e5e0');tint.addColorStop(1,'#b4cccf');
    c.fillStyle=tint;c.fillRect(0,0,w,h);c.translate(w/2,h/2);c.scale(w/6.4,h/3.42);
    c.strokeStyle='#719b9a66';c.lineWidth=.005;c.beginPath();
    for(let lon=-180;lon<=180;lon+=30){const [x]=mapPoint(lon,0);c.moveTo(x,-1.56);c.lineTo(x,1.56);}
    for(let lat=-60;lat<=60;lat+=30){const z=mapPoint(0,lat)[1]-.35;c.moveTo(-3.11,z);c.lineTo(3.11,z);}
    c.stroke();
    c.fillStyle='#84978f';c.shadowColor='#374f47aa';c.shadowBlur=10;c.shadowOffsetX=4;c.shadowOffsetY=7;
    c.fill(coast,'evenodd');
  });
  const sea=matte(0xffffff,.0006);sea.map=seaMap;sea.roughness=.51;
  surface(board,plate(6.4,3.42,.085),sea,0,.192);
  // No bevel on irregular shorelines. Even a small bevel can fold narrow
  // spits of land through themselves and create flashing triangles.
  const land=new THREE.ExtrudeGeometry(shapes,{depth:.044,bevelEnabled:false});
  land.rotateX(-Math.PI/2);
  surface(board,land,[matte(0xfff4dc,.002),matte(0xc7c2af)],0,.192);
}
