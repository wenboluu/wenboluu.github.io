// The exhibits stay in world space. This route only changes the viewing camera.
// Recreate it after resize with the freshly calculated home projection matrix.
export function createCameraPath(THREE, {
  homePosition, homeQuaternion, homeProjection, width, height, stations = [],
}) {
  const home = {
    position: homePosition.clone(),
    quaternion: homeQuaternion.clone(),
    projection: homeProjection.clone(),
  };
  const aspect = width / height;
  const verticalFocal = home.projection.elements[5];
  if (!(aspect > 0 && Number.isFinite(aspect) && verticalFocal > 0)) {
    throw new RangeError('Camera path needs a positive viewport and perspective focal length.');
  }

  // Preserve the home lens: recenter its principal point without changing FOV.
  // Its horizontal scale follows the resized viewport's aspect ratio.
  const centeredProjection = home.projection.clone();
  centeredProjection.elements[0] = verticalFocal / aspect;
  centeredProjection.elements[8] = 0;
  centeredProjection.elements[9] = 0;
  const horizontalFocal = centeredProjection.elements[0];
  const forwardQuaternion = new THREE.Quaternion();
  const stops = stations.map((station) => {
    const b = station.bounds || station;
    if (![b.left, b.right, b.top, b.bottom, b.z].every(Number.isFinite)
        || b.right <= b.left || b.top <= b.bottom) {
      throw new RangeError('Each station needs world-space left, right, top, bottom, and z bounds.');
    }
    // At a centered perspective stop, |NDC x| = focalX * halfWidth / distance.
    // Fit the full physical image and plaque, with 15% room around the station.
    const distance = 1.15 * Math.max(
      horizontalFocal * (b.right - b.left) / 2,
      verticalFocal * (b.top - b.bottom) / 2,
    );
    return new THREE.Vector3(
      (b.left + b.right) / 2,
      (b.top + b.bottom) / 2,
      Math.max(b.z + .58, b.z + distance),
    );
  });

  const clamp = (x) => Math.max(0, Math.min(1, x));
  // Zero velocity and acceleration at each join makes forward/reverse identical.
  const ease = (x) => {
    const t = clamp(x);
    return t * t * t * (10 + t * (-15 + 6 * t));
  };

  function at(position) {
    const s = Math.max(0, Math.min(stops.length, Number.isFinite(position) ? position : 0));
    if (s === 0 || stops.length === 0) {
      return {
        position: home.position.clone(),
        quaternion: home.quaternion.clone(),
        projection: home.projection.clone(),
      };
    }

    const projection = centeredProjection.clone();
    let eye;
    let quaternion;
    if (s < 1) {
      const target = stops[0];
      // Translate along the wall first so the first frame enters the view before
      // approaching it. No orbit or abrupt lens change accompanies that reveal.
      const lateral = ease(s / 0.80);
      const settle = ease(s);
      const dollyStart = target.z < home.position.z ? 0.38 : 0.18;
      const dolly = ease((s - dollyStart) / (1 - dollyStart));
      eye = new THREE.Vector3(
        THREE.MathUtils.lerp(home.position.x, target.x, lateral),
        THREE.MathUtils.lerp(home.position.y, target.y, settle),
        THREE.MathUtils.lerp(home.position.z, target.z, dolly),
      );
      quaternion = home.quaternion.clone().slerp(forwardQuaternion, settle);
      // Keep every element of the exact custom hero projection at the start.
      // Only its principal point and resized horizontal focal scale converge.
      projection.elements[0] = THREE.MathUtils.lerp(home.projection.elements[0], horizontalFocal, settle);
      projection.elements[8] = home.projection.elements[8] * (1 - settle);
      projection.elements[9] = home.projection.elements[9] * (1 - settle);
    } else {
      const index = Math.min(Math.floor(s) - 1, stops.length - 1);
      const next = Math.min(index + 1, stops.length - 1);
      const t = s - (index + 1);
      eye = stops[index].clone().lerp(stops[next], ease(t));
      // A small physical pullback opens peripheral context during a wall slide.
      // This bump and both derivatives vanish at the stationary exhibit views.
      eye.z += 0.35 * 64 * t * t * t * (1 - t) * (1 - t) * (1 - t);
      quaternion = forwardQuaternion.clone();
    }
    return {position: eye, quaternion, projection};
  }

  function apply(camera, position) {
    const pose = at(position);
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    camera.projectionMatrix.copy(pose.projection);
    camera.projectionMatrixInverse.copy(pose.projection).invert();
    camera.updateMatrixWorld(true);
    return pose;
  }

  return {at, apply};
}
