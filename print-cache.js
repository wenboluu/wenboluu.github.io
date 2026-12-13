// Prepare at most one full-resolution print per frame. A queued job checks
// the current clipping rectangles again, since scrolling can outrun decoding.
// Only the DOM image stays resident for rows outside the reading window.
export function printCache(frames, {prepare, release, schedule = requestAnimationFrame}) {
  let pending = false;
  function run() {
    pending = false;
    const next = frames.find(frame => frame.ready && frame.wanted && !frame.cached);
    if (!next) return;
    try {
      prepare(next);
      next.cached = true;
    } catch (error) {
      next.ready = false;
      console.warn('Could not prepare publication print', next.id, error);
    }
    refresh();
  }
  function refresh() {
    for (const frame of frames) {
      if (frame.cached && !frame.wanted) {
        release(frame);
        frame.cached = false;
      }
    }
    if (!pending && frames.some(frame => frame.ready && frame.wanted && !frame.cached)) {
      pending = true;
      schedule(run);
    }
  }
  return refresh;
}
