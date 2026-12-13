// The distant walls are part of the original cyclorama, with its same
// matte plaster, window penumbra, concave foot shading and satin floor.
export function softenGallery({THREE,scene,variant,name,research,life,material}){
 for(const root of variant.reflectionObjects||[])root.traverse(o=>{if(o.isMesh){o.material=material;const h=o.geometry?.parameters?.height;if(o.geometry.type==='BoxGeometry'&&h>3){const bottom=o.position.y-h/2;o.scale.y=8/h;o.position.y=bottom+4;}if(o.geometry.type==='ExtrudeGeometry')o.scale.y=8/4.35;}});
 const coves=new THREE.Group();coves.name='gallery-seamless-wall-feet';scene.add(coves);
 function strip(samples,profile){const positions=[],normals=[],indices=[],N=32;
  for(let i=0;i<=samples;i++)for(let j=0;j<=N;j++){const {p,n}=profile(i/samples,j/N);positions.push(...p);normals.push(...n);}
  for(let i=0;i<samples;i++)for(let j=0;j<N;j++){const a=i*(N+1)+j,b=a+N+1;indices.push(a,b,a+1,a+1,b,b+1);}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setIndex(indices);
  const m=new THREE.Mesh(geo,material);m.receiveShadow=true;coves.add(m);
 }
 if(name==='curve')strip(160,(u,v)=>{const theta=u*1.12,a=v*Math.PI/2,r=19.95+.60*Math.sin(a);return {p:[4+r*Math.sin(theta),.60*(1-Math.cos(a)),20-r*Math.cos(theta)],n:[-Math.sin(theta)*Math.sin(a),Math.cos(a),Math.cos(theta)*Math.sin(a)]};});
 if(name==='partitions')for(const [g,width]of [[research,9.1],[life,8.1]]){
  strip(30,(u,v)=>{const a=v*Math.PI/2,x=(u-.5)*width,z=-.07+.55*(1-Math.sin(a));const p=new THREE.Vector3(x,.55*(1-Math.cos(a))-g.position.y,z).applyAxisAngle(new THREE.Vector3(0,1,0),g.rotation.y).add(g.position);const n=new THREE.Vector3(0,Math.cos(a),Math.sin(a)).applyAxisAngle(new THREE.Vector3(0,1,0),g.rotation.y);return {p:p.toArray(),n:n.toArray()};});
 }
 variant.reflectionObjects.push(coves);
}
