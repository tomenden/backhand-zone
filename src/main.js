import { createScene, CAMERAS } from './scene.js';
import { PHASES, phaseAt, DURATION } from './pose.js';
import { FUNDAMENTALS, FIXES, ROUTINE_CUES, SHADOW_WORDS, GRIP_INFO } from './content.js';
import { mountGripViewer, GRIP_VIEWS } from './grip.js';
import { GRIPS } from './hand.js';
import { createMiniClips, CARD_CLIPS } from './mini.js';

const $ = (id) => document.getElementById(id);
const stage = createScene($('stage'));
const minis = createMiniClips(stage);
const gripViewer = mountGripViewer($('gripStage'));
window.__bz = { gripViewer, stage };
stage.human.ready.finally(() => document.querySelector('.viewer').classList.remove('loading'));

let stageVisible = true;
new IntersectionObserver(([e]) => (stageVisible = e.isIntersecting)).observe($('stage'));

// ---------------- playback state ----------------
const state = {
  t: 0,
  playing: true,
  speed: 0.5,
  holdUntil: 0, // wall-clock ms; pauses briefly on contact/finish while looping
  lefty: localStorage.getItem('bz.lefty') === '1',
  onTick: null, // routine hook
};

const SPEEDS = [0.25, 0.5, 1];
$('speeds').innerHTML = SPEEDS.map((s) => `<button data-speed="${s}">${s}×</button>`).join('');
$('speeds').addEventListener('click', (e) => {
  const s = e.target.dataset.speed;
  if (s) setSpeed(Number(s));
});
function setSpeed(s) {
  state.speed = s;
  for (const b of $('speeds').children) b.classList.toggle('on', Number(b.dataset.speed) === s);
}
setSpeed(state.speed);

$('viewButtons').innerHTML = Object.entries(CAMERAS).map(([k, c]) => `<button data-view="${k}">${c.label}</button>`).join('');
$('viewButtons').addEventListener('click', (e) => {
  if (e.target.dataset.view) setView(e.target.dataset.view);
});
function setView(v, instant = false) {
  stage.setView(v, instant);
  for (const b of $('viewButtons').children) b.classList.toggle('on', b.dataset.view === v);
}

$('phaseTrack').innerHTML = PHASES.map(
  (p) => `<button data-phase="${p.id}" style="flex:${p.to - p.from}" title="${p.name}">${p.short}</button>`,
).join('');
$('phaseTrack').addEventListener('click', (e) => {
  const id = e.target.dataset.phase;
  if (id) jumpToPhase(id);
});

function jumpToPhase(id, pause = true) {
  const p = PHASES.find((x) => x.id === id);
  state.t = p.jump;
  if (pause) setPlaying(false);
}

function setPlaying(on) {
  state.playing = on;
  $('playBtn').textContent = on ? '❚❚' : '▶';
}
$('playBtn').addEventListener('click', () => setPlaying(!state.playing));
$('scrub').addEventListener('input', (e) => {
  state.t = (e.target.value / 1000) * DURATION;
  setPlaying(false);
});
$('trailChk').addEventListener('change', (e) => (stage.options.trail = e.target.checked));
$('linesChk').addEventListener('change', (e) => (stage.options.bodyLines = e.target.checked));

// ---------------- handedness ----------------
function applyHandedness() {
  stage.setLefty(state.lefty);
  $('lefty').checked = state.lefty;
  document.body.classList.toggle('lefty', state.lefty);
  const active = document.querySelector('#viewButtons .on')?.dataset.view ?? 'side';
  setView(active, true);
  minis.setLefty(state.lefty);
  gripViewer.setLefty(state.lefty);
  renderFundamentalText();
  renderGripInfo();
  lastPhase = null;
  if (currentFix != null) showFix(currentFix);
}
$('lefty').addEventListener('change', (e) => {
  state.lefty = e.target.checked;
  localStorage.setItem('bz.lefty', state.lefty ? '1' : '0');
  applyHandedness();
});

// Content is authored for right-handers; swap sides for lefties.
function hand(text) {
  if (!state.lefty) return text;
  return text.replace(/\b(left|right|Left|Right)\b/g, (w) =>
    ({ left: 'right', right: 'left', Left: 'Right', Right: 'Left' })[w],
  );
}

// ---------------- fundamentals ----------------
$('cards').innerHTML = FUNDAMENTALS.map(
  (f, i) => `
  <article class="card" data-phase="${f.phase}" data-id="${f.id}">
    <div class="clip"><canvas></canvas><span class="num">${i + 1}</span></div>
    <div class="card-body">
      <h3>${f.title}</h3>
      <div class="cue"></div>
      <p class="why"></p>
      <ul></ul>
    </div>
  </article>`,
).join('');
for (const card of $('cards').children) minis.add(card.querySelector('canvas'), CARD_CLIPS[card.dataset.id]);

function renderFundamentalText() {
  for (const card of $('cards').children) {
    const f = FUNDAMENTALS.find((x) => x.id === card.dataset.id);
    card.querySelector('.cue').textContent = `“${hand(f.cue)}”`;
    card.querySelector('.why').textContent = hand(f.why);
    card.querySelector('ul').innerHTML = f.how.map((h) => `<li>${hand(h)}</li>`).join('');
  }
}
$('cards').addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  if (card.dataset.id === 'grip') return $('grip').scrollIntoView({ behavior: 'smooth' });
  jumpToPhase(card.dataset.phase);
  $('model').scrollIntoView({ behavior: 'smooth' });
});

// ---------------- grip ----------------
let currentGrip = 'eastern';
$('gripButtons').innerHTML = ['continental', 'eastern', 'semiwestern']
  .map((g) => `<button data-grip="${g}"><b>${GRIPS[g].label}</b><small>Bevel ${GRIPS[g].bevel} · ${GRIPS[g].use}</small></button>`)
  .join('');
$('gripButtons').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) setGrip(b.dataset.grip);
});
$('gripViews').innerHTML = Object.entries(GRIP_VIEWS).map(([k, v]) => `<button data-view="${k}">${v.label}</button>`).join('');
$('gripViews').addEventListener('click', (e) => {
  const v = e.target.dataset.view;
  if (!v) return;
  gripViewer.setView(v);
  for (const b of $('gripViews').children) b.classList.toggle('on', b.dataset.view === v);
});
$('gripViews').children[0].classList.add('on');
function setGrip(g) {
  currentGrip = g;
  gripViewer.setGrip(g);
  for (const b of $('gripButtons').children) b.classList.toggle('on', b.dataset.grip === g);
  renderGripInfo();
}
function renderGripInfo() {
  const g = GRIP_INFO[currentGrip];
  $('gripInfo').innerHTML = `
    <div class="grip-tag ${currentGrip}">${g.tag}</div>
    <h3 class="grip-title">${g.title}</h3>
    <ul class="grip-points">${g.points.map((p) => `<li>${hand(p)}</li>`).join('')}</ul>
    <p class="grip-tip">${hand(g.tip)}</p>`;
  document.querySelector('#grip .dir').textContent = state.lefty ? 'counter-clockwise' : 'clockwise';
}
setGrip('eastern');

// ---------------- off-day fixer ----------------
let currentFix = null;
$('symptoms').innerHTML = FIXES.map((f, i) => `<button data-i="${i}">${f.symptom}</button>`).join('');
$('symptoms').addEventListener('click', (e) => {
  const i = e.target.dataset.i;
  if (i != null) showFix(Number(i));
});
function showFix(i) {
  currentFix = i;
  const f = FIXES[i];
  for (const b of $('symptoms').children) b.classList.toggle('on', Number(b.dataset.i) === i);
  const card = $('fixCard');
  card.hidden = false;
  card.innerHTML = `
    <div class="fix-cue">“${hand(f.fix)}”</div>
    <div class="fix-row"><b>Likely cause</b><span>${hand(f.cause)}</span></div>
    <div class="fix-row"><b>Try this</b><span>${hand(f.drill)}</span></div>`;
}

// ---------------- zone routine ----------------
const voice = {
  on: true,
  say(text, rate = 1) {
    if (!this.on || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    window.speechSynthesis.speak(u);
  },
  stop() {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  },
};
$('voiceChk').addEventListener('change', (e) => {
  voice.on = e.target.checked;
  if (!voice.on) voice.stop();
});

const STEPS = [
  { id: 'breathe', label: 'Breathe' },
  { id: 'watch', label: 'Watch' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'cue', label: 'One cue' },
];

let routine = null; // { step, cancel, skip }

function sleep(ms, r) {
  return new Promise((res) => {
    const id = setTimeout(res, ms);
    r.cleanups.push(() => {
      clearTimeout(id);
      res();
    });
  });
}

function renderSteps(active) {
  $('zoneSteps').innerHTML = STEPS.map(
    (s, i) => `<span class="${i === active ? 'on' : i < active ? 'done' : ''}">${i + 1}. ${s.label}</span>`,
  ).join('');
}

async function runStep(i, r) {
  renderSteps(i);
  r.cleanups = [];
  const body = $('zoneBody');
  const step = STEPS[i].id;

  if (step === 'breathe') {
    setView('side');
    jumpToPhase('ready');
    body.innerHTML = `
      <h2>Arrive</h2>
      <div class="breath"><div class="orb" id="orb"></div><div class="breath-label" id="breathLabel">Get ready</div></div>
      <p class="muted">Three slow breaths. Long exhales calm the nerves.</p>`;
    voice.say('Three slow breaths. In through the nose.');
    await sleep(2500, r);
    for (let n = 0; n < 3 && !r.done; n++) {
      $('orb').className = 'orb in';
      $('breathLabel').textContent = `In… (${n + 1}/3)`;
      await sleep(4000, r);
      if (r.done) break;
      $('orb').className = 'orb out';
      $('breathLabel').textContent = 'Out…';
      await sleep(6000, r);
    }
  }

  if (step === 'watch') {
    body.innerHTML = `
      <h2>Watch the picture</h2>
      <p class="big-cue" id="watchCue"></p>
      <p class="muted" id="watchNote">Slow motion first, then real speed. Just watch, no need to analyse.</p>`;
    const views = ['side', 'behind', 'front'];
    for (let n = 0; n < 6 && !r.done; n++) {
      const slow = n < 3;
      setSpeed(slow ? 0.35 : 1);
      setView(views[n % 3]);
      state.t = 0;
      setPlaying(true);
      $('watchNote').textContent = slow
        ? `Slow motion, ${['side', 'behind', 'from the net'][n % 3]} (${n + 1}/3)`
        : `Real speed (${n - 2}/3)`;
      if (slow) voice.say(['Turn early.', 'Drop, and lift.', 'Out front. Hold.'][n], 0.95);
      await sleep(((DURATION + 0.1) / state.speed) * 1000, r);
    }
  }

  if (step === 'shadow') {
    setView('behind');
    setSpeed(0.5);
    body.innerHTML = `
      <h2>Shadow swings</h2>
      <p class="muted">Racket in hand, or just your arm. Swing with the model and say the words.</p>
      <div class="shadow-word" id="shadowWord">Ready</div>
      <div class="reps" id="reps"></div>`;
    const REPS = 8;
    const marks = [0.55, 0.98, 1.2, 1.7]; // stroke times for Turn / Drop / Hit / Hold
    for (let rep = 0; rep < REPS && !r.done; rep++) {
      $('reps').textContent = `${rep + 1} / ${REPS}`;
      state.t = 0.2;
      setPlaying(true);
      let said = 0;
      await new Promise((res) => {
        state.onTick = (t) => {
          if (r.done) return res();
          if (said < marks.length && t >= marks[said]) {
            $('shadowWord').textContent = SHADOW_WORDS[said];
            $('shadowWord').classList.remove('pop');
            void $('shadowWord').offsetWidth;
            $('shadowWord').classList.add('pop');
            voice.say(SHADOW_WORDS[said], 1.1);
            said++;
          }
          if (t >= 2.0) res();
        };
        r.cleanups.push(res);
      });
      state.onTick = null;
      setPlaying(false);
      await sleep(900, r);
    }
    state.onTick = null;
  }

  if (step === 'cue') {
    setSpeed(0.5);
    setPlaying(true);
    const saved = localStorage.getItem('bz.cue');
    body.innerHTML = `
      <h2>Pick one cue for today</h2>
      <p class="muted">Just one. Everything else is already in there.</p>
      <div class="cue-pick" id="cuePick">${ROUTINE_CUES.map(
        (c) => `<button class="${c === saved ? 'on' : ''}">${c}</button>`,
      ).join('')}</div>
      <div class="today" id="today"></div>`;
    const showToday = (c) => {
      $('today').innerHTML = c
        ? `<div class="today-label">Today</div><div class="today-cue">${c}</div><p class="muted">On court, keep this one cue and otherwise just watch the ball: say <b>“bounce”</b> when it lands, <b>“hit”</b> at contact.</p><button class="primary" id="zoneDone">Go play →</button>`
        : '';
      $('zoneDone')?.addEventListener('click', closeZone);
    };
    showToday(saved);
    $('cuePick').addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      for (const b of $('cuePick').children) b.classList.toggle('on', b === e.target);
      const c = e.target.textContent;
      localStorage.setItem('bz.cue', c);
      showToday(c);
      voice.say(`Today: ${c}`);
    });
    await new Promise((res) => r.cleanups.push(res));
  }
}

async function openZone() {
  closeZone();
  document.body.classList.add('zone-on');
  $('zone').hidden = false;
  window.scrollTo({ top: 0 });
  const r = { done: false, cleanups: [], skip: null };
  routine = r;
  for (let i = 0; i < STEPS.length && !r.done; i++) {
    r.stepIndex = i;
    await runStep(i, r);
  }
}

function endStep(r) {
  const cs = r.cleanups;
  r.cleanups = [];
  cs.forEach((c) => c());
}

$('zoneSkip').addEventListener('click', () => {
  if (!routine) return;
  voice.stop();
  // Mark the step done so the loops inside it exit, then continue.
  const r = routine;
  r.done = true;
  endStep(r);
  const next = r.stepIndex + 1;
  if (next >= STEPS.length) return closeZone();
  const r2 = { done: false, cleanups: [] };
  routine = r2;
  (async () => {
    for (let i = next; i < STEPS.length && !r2.done; i++) {
      r2.stepIndex = i;
      await runStep(i, r2);
    }
  })();
});

function closeZone() {
  if (routine) {
    routine.done = true;
    endStep(routine);
    routine = null;
  }
  state.onTick = null;
  voice.stop();
  document.body.classList.remove('zone-on');
  $('zone').hidden = true;
  setSpeed(0.5);
  setPlaying(true);
}
$('zoneBtn').addEventListener('click', openZone);
$('zoneClose').addEventListener('click', closeZone);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && routine) closeZone();
  if (e.key === ' ' && !routine && e.target === document.body) {
    e.preventDefault();
    setPlaying(!state.playing);
  }
});

// ---------------- loop ----------------
let last = performance.now();
let lastPhase = null;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (state.playing && now >= state.holdUntil) {
    const prev = state.t;
    state.t += dt * state.speed;
    // While browsing (not in the routine), pause briefly at contact and finish.
    if (!routine) {
      for (const mark of [1.2, 1.7]) {
        if (prev < mark && state.t >= mark) {
          state.t = mark;
          state.holdUntil = now + 700;
        }
      }
    }
    if (state.t >= DURATION) state.t = 0;
  }

  minis.tick(dt);
  stage.update(state.t);
  state.onTick?.(state.t);
  if (stageVisible) stage.render(dt);

  const ph = phaseAt(state.t);
  if (ph !== lastPhase) {
    lastPhase = ph;
    $('phaseName').textContent = ph.name;
    $('phaseCue').textContent = hand(ph.cue);
    for (const b of $('phaseTrack').children) b.classList.toggle('on', b.dataset.phase === ph.id);
  }
  $('scrub').value = String(Math.round((state.t / DURATION) * 1000));
  requestAnimationFrame(frame);
}

setView('side', true);
applyHandedness();
requestAnimationFrame(frame);

// Shortcuts for debugging / screenshots: ?t=1.2&view=behind
const q = new URLSearchParams(location.search);
if (q.has('t')) {
  state.t = Number(q.get('t'));
  setPlaying(false);
}
if (q.has('view')) setView(q.get('view'), true);
