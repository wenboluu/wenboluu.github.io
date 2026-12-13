const names = ['About', 'Research', 'Life'];
const hashes = names.map(name => '#' + name.toLowerCase());
const legacy = new Map([['#home','#about'],['#publications','#research'],['#contact','#about']]);

function currentLocation() {
  const index = hashes.indexOf(legacy.get(location.hash) ?? location.hash);
  if (index >= 0) return index;
  const position = Number(new URL(location.href).searchParams.get('position'));
  return Number.isFinite(position) ? Math.max(0, Math.min(2, position)) : 0;
}

// The reading axis is vertical. Only an unambiguous horizontal gesture can
// change rooms; the inertial tail of a trackpad swipe belongs to the same trip.
export function createNavigation({travel, papers, projection=false}) {
  const tabs = [...document.querySelectorAll('.site-header [data-station]')];
  const mark = document.querySelector('.nav-mark');
  const arrows = [...document.querySelectorAll('.gallery-nav [data-step]')];
  const home = document.querySelector('.wordmark');
  const scene = document.getElementById('scene');
  const aboutLabel = scene.getAttribute('aria-label');
  const initial = currentLocation();
  let target = Math.round(initial), settled = -1, positions;
  let inspecting = !Number.isInteger(initial);

  function resize() {
    positions = tabs.map(tab => ({x:tab.offsetLeft, width:tab.offsetWidth}));
  }
  resize();

  function go(index, via, record = true) {
    if (index < 0 || index >= names.length || (index === target && !inspecting)) return;
    inspecting = false;
    target = index;
    if (record) {
      const url = new URL(location.href);
      url.searchParams.delete('position');
      url.hash = hashes[index];
      history.pushState(null, '', url);
    }
    travel(target, via);
  }
  function follow(event, index) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    go(index, 'nav');
  }
  tabs.forEach((tab, index) => tab.addEventListener('click', event => follow(event, index)));
  home.addEventListener('click', event => follow(event, 0));
  arrows.forEach(arrow => arrow.addEventListener('click', () => go(target + Number(arrow.dataset.step),'edge')));
  const restore = () => go(Math.round(currentLocation()),'nav',false);
  addEventListener('popstate', restore);
  addEventListener('hashchange', restore);

  let wheelTime = -Infinity, swept = 0, consumed = false;
  addEventListener('wheel', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const {deltaX,deltaY,deltaMode} = event;
    const scroll = settled === 1 && papers.scrollElement;
    const factor = deltaMode === 1 ? 16 : deltaMode === 2 ? innerHeight : 1;
    const now = performance.now();
    if (now - wheelTime > 205) { swept = 0; consumed = false; }
    wheelTime = now;
    if (Math.abs(deltaX) > Math.abs(deltaY) * 1.8) {
      event.preventDefault();
      if (consumed || settled < 0) return;
      swept += deltaX * factor;
      if (Math.abs(swept) >= 64) {
        consumed = true;
        go(target + Math.sign(swept),'edge');
      }
    } else if (scroll && !scroll.contains(event.target)) {
      event.preventDefault();
      scroll.scrollBy({top:deltaY * factor, behavior:'instant'});
    }
  }, {passive:false});

  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest('input,textarea,select,[contenteditable="true"],[role="slider"]')) return;
    const key = event.key;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      if (!event.repeat) go(target + (key === 'ArrowRight' ? 1 : -1),'edge');
      return;
    }
    const scroll = settled === 1 && papers.scrollElement;
    if (!scroll || scroll.contains(event.target) || (key === ' ' && event.target.closest('a,button,summary'))) return;
    const page = scroll.clientHeight * .87;
    const delta = {ArrowUp:-48, ArrowDown:48, PageDown:page, PageUp:-page,
      Home:-scroll.scrollHeight, End:scroll.scrollHeight, ' ':event.shiftKey ? -page : page}[key];
    if (delta !== undefined) { event.preventDefault(); scroll.scrollBy({top:delta}); }
  });

  let touch;
  addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  addEventListener('touchend', event => {
    if (!touch || event.touches.length || !event.changedTouches[0]) return;
    const end = event.changedTouches[0], dx = touch.clientX - end.clientX, dy = touch.clientY - end.clientY;
    touch = null;
    if (Math.abs(dx) > 64 && Math.abs(dx) > 2 * Math.abs(dy)) go(target + Math.sign(dx),'edge');
  }, {passive:true});
  addEventListener('touchcancel', () => { touch = null; });

  let lastIndex=-1,lastTarget=-1,lastPlaying;
  function render(s, playing) {
    const a = Math.min(1, Math.floor(s)), t = s - a;
    const p = positions[a], q = positions[a+1];
    mark.style.transform = 'translateX(' + (p.x+(q.x-p.x)*t) + 'px) scaleX(' + (p.width+(q.width-p.width)*t) + ')';
    const index = Math.round(s);
    document.body.dataset.position = s.toFixed(4);
    if(index===lastIndex&&target===lastTarget&&playing===lastPlaying)return;
    lastIndex=index;lastTarget=target;lastPlaying=playing;
    document.body.dataset.station = index;
    document.body.classList.toggle('camera-moving', playing);
    settled = playing ? -1 : index;
    tabs.forEach((tab, i) => {
      if (i === index) tab.setAttribute('aria-current','page');
      else tab.removeAttribute('aria-current');
    });
    for (const arrow of arrows) {
      const next = target + Number(arrow.dataset.step);
      if (!names[next] && document.activeElement === arrow && arrow.matches(':focus-visible')) tabs[target].focus({preventScroll:true});
      arrow.hidden = !names[next];
      if (!arrow.hidden) arrow.setAttribute('aria-label','Go to ' + names[next]);
    }
    if (playing) return;
    document.title = index === 0 ? 'Wenbo Lu' : names[index] + ' · Wenbo Lu';
    scene.tabIndex = index === 2 ? -1 : 0;
    const worldLabel=projection ? 'World relief map. Choose a pin or use the photograph buttons to change the projection.' : 'World map with pinned travel photographs.';
    scene.setAttribute('aria-label',[aboutLabel,'Reading lamp. Press Enter to greet it.',worldLabel][index]);
  }
  return {initial, render, resize};
}
