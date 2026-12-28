// The page: the words round the drawing, the steps, the slider, the turn and the theme. `window.explain` is what the
// command line drives: any moment of the story, drawn the same way every time.

(() => {
  const scene = window.SCENE;
  const $ = (q) => document.querySelector(q);
  const root = document.documentElement;
  const solids = solidsOf(scene.parts);
  const story = makeStory(scene);
  const view = makeView(scene, solids, story);
  const now = { t: -1, open: 1, yaw: 0, pitch: 0, focus: null };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const last = scene.length - 0.001;
  const stage = $('#stage');
  let mode = { wide: false, places: null, size: [0, 0] };

  const labels = scene.labels.map((l, i) => {
    const el = document.createElement('li');
    el.innerHTML = `<button type="button"><i>${i + 1}</i><span><b></b> <span></span></span></button>`;
    el.querySelector('b').textContent = l.text ? `${l.name}.` : l.name;
    el.querySelector('span span').textContent = l.text;
    if (!l.text) el.className = 'small';
    el.firstChild.onclick = () => focusOn(l.thing);
    $('#labels').append(el);
    return { ...l, el };
  });

  // Before the story starts the close-up shows what one of its later steps is about, by its name.
  const glance = scene.steps.map((s) => ({ look: s.look, name: scene.labels.find((l) => s.look.includes(l.thing))?.name })).reverse().find((g) => g.name && g.look.length > 1) || { look: scene.steps[0].look, name: '' };

  function arrange() {
    const film = document.body.classList.contains('feed');
    const wide = !film && innerWidth >= 900 && innerWidth > innerHeight * 1.05;
    document.body.dataset.mode = wide ? 'wide' : 'narrow';
    labels.forEach((l) => l.el.removeAttribute('style'));
    // The longest sentence sets the caption's height once, so nothing moves from step to step.
    const caption = $('#caption');
    caption.style.minHeight = '';
    const said = caption.textContent;
    caption.style.minHeight = `${Math.max(...[said, scene.hook, ...scene.steps.map((s) => s.caption)].map((t) => {
      caption.textContent = t;
      return caption.offsetHeight;
    }))}px`;
    caption.textContent = said;
    // On a phone the drawing gets the height its shape can use, and no empty band.
    const [bx0, by0, bx1, by1] = view.bounds;
    const fits = () => (film || document.body.dataset.mode === 'wide' ? '' : `${Math.round(Math.max(innerWidth * 0.62, Math.min(innerHeight * 0.52, 480, (Math.min(innerWidth, 704) * (by1 - by0) * 1.15) / (bx1 - bx0))))}px`);
    $('#view').style.height = fits();
    // Turned on a wide page and made narrow: nobody could turn it back there.
    if (!wide) Object.assign(now, { yaw: 0, pitch: 0 });
    let [w, h] = [stage.clientWidth, stage.clientHeight];
    mode = { wide, places: null, size: [w, h] };
    if (wide) {
      const rem = parseFloat(getComputedStyle(root).fontSize);
      for (const l of labels) {
        l.sizes = (l.text ? [[13, 0], [10.5, 10], [16, 14], [8.5, 40]] : [[11, 0]]).map(([many, cost]) => {
          l.el.style.width = `${many * rem}px`;
          const box = l.el.firstChild.getBoundingClientRect();
          return { w: Math.ceil(l.text ? many * rem : l.el.querySelector('b').getBoundingClientRect().width + 2), h: Math.ceil(box.height), cost };
        });
      }
      const found = solveLabels({
        width: w, height: h, bounds: view.bounds, labels, line: 1.38 * 0.875 * rem, lens: { r: 5.6 * rem },
        shapes: (s, x, y) => ({
          hulls: view.hulls.map(({ hull, box }) => ({ hull: hull.map(([a, b]) => [a * s + x, b * s + y]), box: [box[0] * s + x, box[1] * s + y, box[2] * s + x, box[3] * s + y] })),
          points: view.unitAnchors.map((list) => list.map(([a, b]) => [a * s + x, b * s + y])),
        }),
      });
      if (found) {
        mode = { ...mode, ...found, r: 5.6 * rem };
        found.places.forEach((p, i) => Object.assign(labels[i].el.style, { left: `${p.box[0]}px`, top: `${p.box[1]}px`, width: `${p.w + 2}px` }));
      } else {
        // Too little room for lines: the page tells the same with numbers.
        document.body.dataset.mode = 'narrow';
        $('#view').style.height = fits();
        [w, h] = [stage.clientWidth, stage.clientHeight];
        mode = { wide: false, places: null, size: [w, h] };
      }
    }
    stage.setAttribute('viewBox', `0 0 ${w} ${h}`);
    $('#lens').style.display = mode.lens ? '' : 'none';
    if (mode.lens) {
      document.querySelectorAll('.eye').forEach((c) => ['cx', 'cy', 'r'].forEach((k) => c.setAttribute(k, k === 'r' ? mode.r : mode.lens[k])));
      Object.assign($('#close').style, { left: `${mode.lens.cx}px`, top: `${mode.lens.cy + mode.r + 6}px` });
    }
    $('#close').style.display = mode.lens ? '' : 'none';
    draw();
  }

  function cameraNow() {
    const [w, h] = mode.size;
    // A phone's pins need room over the highest thing; a film has none.
    const [closer, above] = document.body.classList.contains('feed') ? [1.45, 0] : [2, 30];
    const [k, x, y] = mode.places ? [mode.scale, mode.x, mode.y] : view.follow(now.t, w, h, closer, above);
    return view.cameraAt([x, y], k, now.yaw, now.pitch);
  }

  function draw() {
    const cam = cameraNow();
    $('#world').innerHTML = drawWorld(scene, solids, story, cam, now);
    const i = story.stepAt(now.t);
    const step = scene.steps[i];
    const told = new Set(now.focus ? [now.focus] : step?.tell);
    let marks = '';
    labels.forEach((l, n) => {
      const place = mode.places?.[n];
      const { p, fade } = view.anchorAt(view.anchors[n][place ? place.pi : view.numbered[n].i], cam, now.t, now.open);
      const lit = told.has(l.thing);
      const gone = fade < 0.3;
      l.el.classList.toggle('lit', lit);
      l.el.classList.toggle('quiet', !lit && told.size > 0);
      l.el.classList.toggle('gone', gone);
      if (gone) return;
      const dim = !lit && told.size ? ' quiet' : '';
      if (place) marks += `<g class="mark${lit ? ' lit' : ''}${dim}"><line x1="${place.from[0]}" y1="${place.from[1]}" x2="${p[0]}" y2="${p[1]}"/><circle cx="${p[0]}" cy="${p[1]}" r="2.4"/></g>`;
      // A pin: the number stands over the thing, not on what is written there.
      else marks += `<g class="mark number${lit ? ' lit' : ''}${dim}" data-label="${l.thing}"><line x1="${p[0]}" y1="${p[1] - 12}" x2="${p[0]}" y2="${p[1]}"/><circle cx="${p[0]}" cy="${p[1] - 22}" r="10.5"/><text x="${p[0]}" y="${p[1] - 18}">${n + 1}</text></g>`;
    });
    $('#marks').innerHTML = marks;
    if (mode.lens) {
      const b = frameOf(solids, story, cam, step?.look || glance.look, now) || view.bounds;
      const k = Math.min(3.2, (mode.r * 1.6) / Math.max(b[2] - b[0], b[3] - b[1]));
      $('#zoom').setAttribute('transform', `translate(${mode.lens.cx - (k * (b[0] + b[2])) / 2} ${mode.lens.cy - (k * (b[1] + b[3])) / 2}) scale(${k})`);
      $('#close').textContent = step ? step.close : glance.name;
    }
    document.querySelectorAll('.step').forEach((el, n) => el.setAttribute('aria-current', n === i ? 'step' : 'false'));
    const film = document.body.classList.contains('film');
    $('#caption').textContent = step ? step.caption : film ? scene.hook : 'Press play to see how it works, one step at a time.';
    $('#bar').style.transform = `scaleX(${now.t < 0 ? 0 : now.t / last})`;
  }

  function focusOn(thing) {
    now.focus = now.focus === thing ? null : thing;
    draw();
  }

  function pictures() {
    $('#steps').innerHTML = '';
    scene.steps.forEach((s, i) => {
      const t = s.start + (s.end - s.start) * 0.86;
      const state = { t, open: 1, only: s.look };
      const b = frameOf(solids, story, view.unit, s.look, state) || view.bounds;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'step';
      el.innerHTML = `<svg viewBox="${b[0] - 5} ${b[1] - 5} ${b[2] - b[0] + 10} ${b[3] - b[1] + 10}" aria-hidden="true">${drawWorld(scene, solids, story, view.unit, state)}</svg><span></span>`;
      el.querySelector('span').textContent = `${i + 1} ${s.name}`;
      el.onclick = () => play(s.start, s.end - 0.001);
      $('#steps').append(el);
    });
  }

  let run = 0;
  const playing = () => document.body.classList.contains('playing');
  function play(from, to) {
    const mine = ++run;
    now.focus = null;
    if (still.matches) {
      now.t = Math.min(to, scene.steps[story.stepAt(from)].end - 0.001);
      return draw();
    }
    const began = performance.now();
    document.body.classList.add('playing');
    const tick = (time) => {
      if (mine !== run) return;
      now.t = Math.min(to, from + Math.max(0, time - began) / 1000);
      draw();
      if (now.t < to) requestAnimationFrame(tick);
      else stop();
    };
    requestAnimationFrame(tick);
  }
  function stop() {
    run++;
    document.body.classList.remove('playing');
  }
  const move = (by) => {
    const s = scene.steps[Math.max(0, Math.min(scene.steps.length - 1, story.stepAt(now.t) + by))];
    play(s.start, s.end - 0.001);
  };
  $('#play').onclick = () => (playing() ? stop() : play(now.t < 0 || now.t >= last - 0.01 ? 0 : now.t, last));
  $('#next').onclick = () => move(1);
  $('#back').onclick = () => move(-1);
  $('#open')?.addEventListener('input', (e) => {
    now.open = e.target.value / 100;
    draw();
  });
  $('#reset').onclick = () => {
    stop();
    Object.assign(now, { t: -1, open: 1, yaw: 0, pitch: 0, focus: null });
    if ($('#open')) $('#open').value = 100;
    draw();
  };

  function theme(name, keep) {
    LOOK = THEMES[name];
    root.dataset.theme = name;
    $('#theme').textContent = name === 'dark' ? 'Light' : 'Dark';
    $('#theme').setAttribute('aria-label', `Switch to the ${name === 'dark' ? 'light' : 'dark'} theme`);
    // A page opened as a file may have no storage: then the choice lasts as long as the page.
    if (keep) try { localStorage.setItem('explain-theme', name); } catch { /* none here */ }
    pictures();
    draw();
  }
  $('#theme').onclick = () => theme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
  const system = matchMedia('(prefers-color-scheme: light)');
  const chosen = () => {
    try { return localStorage.getItem('explain-theme'); } catch { return null; }
  };
  const first = () => (THEMES[chosen()] ? chosen() : THEMES[scene.theme] ? scene.theme : system.matches ? 'light' : 'dark');
  system.addEventListener('change', () => theme(first()));

  // A drag turns the drawing on a wide page. On a narrow one a finger only scrolls: a thumb never goes quite straight, and
  // the drawing would turn under every scroll. On a tablet it turns once the finger clearly goes sideways.
  let held = null;
  stage.onpointerdown = (e) => {
    held = { x: e.clientX, y: e.clientY, yaw: now.yaw, pitch: now.pitch, moved: false, thing: e.target.closest('[data-label]')?.dataset.label || e.target.closest('#world [data-part]')?.dataset.part.split('.')[0] };
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    if (!held) return;
    const [dx, dy] = [e.clientX - held.x, e.clientY - held.y];
    held.moved ||= Math.hypot(dx, dy) > 5;
    if (!held.moved || document.body.dataset.mode === 'narrow') return;
    held.turns ||= e.pointerType !== 'touch' || (Math.abs(dx) > 12 && Math.abs(dx) > 2 * Math.abs(dy));
    if (!held.turns) return;
    now.yaw = Math.max(-22, Math.min(22, held.yaw - dx * 0.12));
    if (e.pointerType !== 'touch') now.pitch = Math.max(-12, Math.min(18, held.pitch + dy * 0.1));
    draw();
  };
  stage.onpointerup = () => {
    if (held && !held.moved) {
      if (labels.some((l) => l.thing === held.thing)) focusOn(held.thing);
      else if (now.focus) focusOn(now.focus);
    }
    held = null;
  };
  // The browser took the finger for a scroll: the drawing is as it was.
  stage.onpointercancel = () => {
    if (held?.turns) {
      Object.assign(now, { yaw: held.yaw, pitch: held.pitch });
      draw();
    }
    held = null;
  };
  document.onkeydown = (e) => {
    if (e.target.matches('input, button') && e.key === ' ') return;
    if (e.key === ' ') $('#play').click(), e.preventDefault();
    if (e.target.matches('input')) return;
    if (e.key === 'ArrowRight') move(1);
    if (e.key === 'ArrowLeft') move(-1);
  };

  let wait = 0;
  let width = innerWidth;
  addEventListener('resize', () => {
    // A phone hides its address bar as you scroll: that changes the height alone, and nothing may move for it.
    if (innerWidth === width && width < 900) return;
    width = innerWidth;
    clearTimeout(wait);
    wait = setTimeout(arrange, 90);
  });
  document.fonts.ready.then(() => {
    theme(first());
    arrange();
    document.body.dataset.ready = 'yes';
  });

  window.explain = {
    length: scene.length,
    steps: scene.steps.map((s) => ({ name: s.name, end: s.end - 0.001 })),
    hidden: view.hidden,
    theme,
    film(feed) {
      document.body.classList.add('film');
      document.body.classList.toggle('feed', Boolean(feed));
      arrange();
    },
    show(state) {
      stop();
      Object.assign(now, state);
      if ($('#open')) $('#open').value = now.open * 100;
      draw();
    },
    mode: () => ({ labels: Boolean(mode.places), lens: Boolean(mode.lens), scale: mode.scale, stage: mode.size }),
  };
})();
