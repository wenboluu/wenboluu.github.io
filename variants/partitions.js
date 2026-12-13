export function createVariant({THREE,scene,sunlit,metal,research,life}){
 const wallmat=sunlit(new THREE.MeshStandardMaterial({color:0xf0f0ed,roughness:.95}));
 const walls=[];
 function install(group,position,angle,width){group.position.set(...position);group.rotation.y=angle;const wall=new THREE.Mesh(new THREE.BoxGeometry(width,3.8,.22),wallmat);wall.position.copy(group.position).add(new THREE.Vector3(0,.15,-.18).applyAxisAngle(new THREE.Vector3(0,1,0),angle));wall.rotation.y=angle;wall.castShadow=true;wall.receiveShadow=true;scene.add(wall);walls.push(wall);}
 install(research,[7.6,1.7,1.05],-.26,9.1);install(life,[15.0,1.7,6.5],-.70,8.1);
 const wing=new THREE.Mesh(new THREE.BoxGeometry(.22,3.8,2.0),wallmat);wing.position.set(3.25,1.9,.05);wing.castShadow=true;wing.receiveShadow=true;scene.add(wing);walls.push(wing);
 return {stops:[{position:[5.0,1.72,9.6],target:[7.6,1.7,1.05]},{position:[10.0,1.72,12.5],target:[15,1.7,6.5]}],reflectionObjects:walls};
}
