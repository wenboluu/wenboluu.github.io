// The switch, lamps and room share one clock. Sample the current level on
// reversal so rapid clicks never restart a fade at either endpoint.
export function lightClock(initial) {
  let level = initial, from = initial, target = initial, start = 0, duration = 0;
  function sample(now) {
    if (!duration) return level;
    const t = Math.max(0, Math.min(1, (now - start) / duration));
    level = from + (target - from) * t * t * (3 - 2 * t);
    if (t === 1) { level = target; duration = 0; }
    return level;
  }
  return {
    sample,
    to(next, now, instant = false) {
      from = sample(now);
      target = next;
      start = now;
      duration = instant ? 0 : (next ? 1650 : 1360) * Math.sqrt(Math.abs(target - from));
      if (!duration) level = target;
    },
    get active() { return duration > 0; },
    get target() { return target; }
  };
}

export function galleryLight({reduced, studio, transition, interrupt}) {
  const root = document.documentElement;
  const button = document.querySelector('#theme-toggle');
  const meta = document.querySelector('meta[name="theme-color"]');
  let dark = root.dataset.theme === 'dusk';
  const clock = lightClock(Number(dark));
  function label() {
    button.setAttribute('aria-pressed', String(!!clock.target));
    button.title = clock.target ? 'Switch to daylight' : 'Switch to blue hour';
  }
  function step(now) {
    if (!clock.active && !root.hasAttribute('data-relighting')) return false;
    if (reduced.matches) clock.to(clock.target, now, true);
    const level = clock.sample(now);
    studio.setTwilight(level);
    transition.setTwilight(level);
    const useLightInk = level >= .44;
    if (dark !== useLightInk) {
      dark = useLightInk;
      root.dataset.theme = dark ? 'dusk' : 'day';
      meta.content = dark ? '#1b2431' : '#f3f2ef';
      transition.refreshInk();
    }
    if (!clock.active) root.removeAttribute('data-relighting');
    return true;
  }
  const system = window.matchMedia?.('(prefers-color-scheme: dark)');
  function change(next) {
    if (next === clock.target) return;
    const now = performance.now();
    clock.to(next, now, reduced.matches);
    root.setAttribute('data-relighting','');
    label();
    interrupt();
    transition.noticeLight(now, !!next && !reduced.matches);
  }
  function syncSystem() {
    if (root.dataset.followSystem) change(Number(system.matches));
  }
  if (system) {
    system.addEventListener('change', syncSystem);
    syncSystem();
  }
  button.addEventListener('click', () => {
    const next = 1 - clock.target;
    change(next);
    const theme = next ? 'dusk' : 'day';
    const url = new URL(location.href);
    // Switching back to the system colour restores automatic changes.
    const follow = system && next === Number(system.matches);
    if (follow && !url.searchParams.has('theme')) root.dataset.followSystem = 'true';
    else delete root.dataset.followSystem;
    if (window.top===window.self) {
      try {
        if (follow) localStorage.removeItem('gallery-light');
        else localStorage.setItem('gallery-light', theme);
      } catch {}
    }
    if (url.searchParams.has('theme')) {
      url.searchParams.set('theme',theme);
      url.searchParams.delete('wake');
      history.replaceState(history.state,'',url);
    }
  });
  label();
  button.disabled = false;
  return {step, get active(){return root.hasAttribute('data-relighting');}};
}
