// Two adjoining exhibition walls continue the original white studio to its right.
// All exhibits stay installed; the visitor moves and turns in the open room.
export function createVariant({THREE, scene, sunlit, research, life}) {
  const architecture = new THREE.Group();
  architecture.name = 'corner-exhibition-architecture';
  scene.add(architecture);

  const plaster = sunlit(new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(.87, .88, .875, THREE.LinearSRGBColorSpace),
    roughness: .96,
    metalness: 0,
    envMapIntensity: 1.1,
  }));

  const height = 4.8;
  const thickness = .24;
  const radius = .22;
  const length = 8.2;
  const researchYaw = -55 * Math.PI / 180;
  const lifeYaw = -110 * Math.PI / 180;
  const researchWall = new THREE.Vector3(7.85, 0, 2.75);
  const researchTangent = new THREE.Vector3(Math.cos(researchYaw), 0, -Math.sin(researchYaw));
  const corner = researchWall.clone().addScaledVector(researchTangent, length / 2);
  const lifeTangent = new THREE.Vector3(Math.cos(lifeYaw), 0, -Math.sin(lifeYaw));
  const lifeWall = corner.clone().addScaledVector(lifeTangent, length / 2);

  function installWall(name, center, yaw) {
    const wall = new THREE.Group();
    wall.name = name;
    wall.position.copy(center);
    wall.rotation.y = yaw;
    architecture.add(wall);

    const body = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), plaster);
    body.name = `${name}-plaster`;
    body.position.y = height / 2;
    body.receiveShadow = true;
    body.castShadow = true;
    wall.add(body);

    // A real quarter-round floor cove gives the wall a quiet physical footing.
    const positions = [], normals = [], indices = [];
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const angle = i / steps * Math.PI / 2;
      const y = radius * (1 - Math.sin(angle));
      const z = thickness / 2 + radius * (1 - Math.cos(angle));
      for (const x of [-length / 2, length / 2]) {
        positions.push(x, y, z);
        normals.push(0, Math.sin(angle), Math.cos(angle));
      }
      if (i < steps) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indices);
    const cove = new THREE.Mesh(geometry, plaster);
    cove.name = `${name}-floor-cove`;
    cove.receiveShadow = true;
    wall.add(cove);
  }

  installWall('corner-research-wall', researchWall, researchYaw);
  installWall('corner-life-wall', lifeWall, lifeYaw);

  function hang(group, wallCenter, yaw, distance) {
    const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    // The installed prints stand just proud of the .24 m thick wall face.
    const target = wallCenter.clone().addScaledVector(normal, .18);
    target.y = 1.65;
    group.position.copy(target);
    group.rotation.y = yaw;
    if (!group.parent) scene.add(group);
    return {
      position: target.clone().addScaledVector(normal, distance).toArray(),
      target: target.toArray(),
    };
  }

  const stops = [
    hang(research, researchWall, researchYaw, 8.4),
    hang(life, lifeWall, lifeYaw, 7.6),
  ];

  return {stops, reflectionObjects: []};
}
