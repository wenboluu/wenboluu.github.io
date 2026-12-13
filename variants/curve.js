// A single, concave exhibition ribbon. The visitor moves along its inner arc;
// the robot and the home composition remain in their original room.
export function createVariant({ THREE, scene, sunlit, research, life }) {
  const center = { x: 4, z: 20 };
  const exhibitRadius = 20;
  const cameraRadius = 11.6;
  const eyeHeight = 1.65;
  const researchAngle = .34;
  const lifeAngle = .83;
  const architecture = new THREE.Group();
  architecture.name = 'Curved white gallery promenade';
  scene.add(architecture);

  const plaster = sunlit(new THREE.MeshStandardMaterial({
    color: 0xf5f4f0,
    roughness: .88,
    metalness: 0,
    envMapIntensity: .32,
  }));

  // Extruding an annular plan produces a genuinely curved wall with a broad,
  // uninterrupted inner face, a rounded leading edge and a visible top return.
  const wallPlan = new THREE.Shape();
  const startAngle = Math.PI / 2;
  const endAngle = startAngle - 1.12;
  const innerRadius = 20.55;
  const outerRadius = 20.86;
  wallPlan.moveTo(center.x, -center.z + innerRadius);
  wallPlan.absarc(center.x, -center.z, innerRadius, startAngle, endAngle, true);
  wallPlan.lineTo(
    center.x + outerRadius * Math.cos(endAngle),
    -center.z + outerRadius * Math.sin(endAngle),
  );
  wallPlan.absarc(center.x, -center.z, outerRadius, endAngle, startAngle, false);
  wallPlan.closePath();
  const wallGeometry = new THREE.ExtrudeGeometry(wallPlan, {
    depth: 4.35,
    bevelEnabled: true,
    bevelThickness: .035,
    bevelSize: .035,
    bevelSegments: 3,
    curveSegments: 144,
    steps: 1,
  });
  wallGeometry.rotateX(-Math.PI / 2);
  const wall = new THREE.Mesh(wallGeometry, plaster);
  wall.name = 'Continuous concave plaster wall';
  wall.castShadow = true;
  wall.receiveShadow = true;
  architecture.add(wall);

  const polar = (radius, angle, height = eyeHeight) => [
    center.x + radius * Math.sin(angle),
    height,
    center.z - radius * Math.cos(angle),
  ];
  const placeExhibit = (group, angle) => {
    group.position.set(...polar(exhibitRadius, angle));
    group.rotation.y = -angle;
  };
  placeExhibit(research, researchAngle);
  placeExhibit(life, lifeAngle);

  const stops = [researchAngle, lifeAngle].map(angle => ({
    position: polar(cameraRadius, angle),
    target: polar(exhibitRadius, angle),
  }));
  const home = { position: [.33, 1, 5.4], target: [.33, 1, 0] };
  const homePolar = point => ({
    angle: Math.atan2(point[0] - center.x, center.z - point[2]),
    radius: Math.hypot(point[0] - center.x, center.z - point[2]),
  });
  const homeEye = homePolar(home.position);
  const homeAim = homePolar(home.target);
  const blend = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  function route(segment, progress) {
    const t = Math.max(0, Math.min(1, progress));
    if (segment === 0) {
      // Exact endpoint objects also preserve the original off-axis hero pose
      // when the engine returns home. Every interior sample stays inside the
      // wall's radius, so the walk cannot cut through the exhibition ribbon.
      if (t === 0) return { position: [...home.position], target: [...home.target] };
      if (t === 1) return { position: [...stops[0].position], target: [...stops[0].target] };
      const height = blend(1, eyeHeight, smooth(t));
      return {
        position: polar(
          blend(homeEye.radius, cameraRadius, smooth(t)),
          blend(homeEye.angle, researchAngle, t),
          height,
        ),
        target: polar(
          blend(homeAim.radius, exhibitRadius, smooth(t)),
          blend(homeAim.angle, researchAngle, t),
          height,
        ),
      };
    }
    if (t === 0) return { position: [...stops[0].position], target: [...stops[0].target] };
    if (t === 1) return { position: [...stops[1].position], target: [...stops[1].target] };
    const angle = blend(researchAngle, lifeAngle, t);
    return {
      position: polar(cameraRadius, angle),
      target: polar(exhibitRadius, angle),
    };
  }

  return { stops, route, reflectionObjects: [architecture] };
}
