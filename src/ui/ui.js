/** DOM user interface: menu, HUD, pause and results overlays. */
import { formatTime, formatDelta, formatClock } from '../format.js';
import { TOP_SPEED_RANGE, STANDARD_TOP_SPEED_KMH, normalizeTuning, isStandardTuning, timeToTopSpeed } from '../sim/tuning.js';
import { POS_MAX, positionToPower, powerToPosition, stepPower, formatTimeToTop } from './slider-scale.js';

function h(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
}

function button(label, cls, onClick) {
  const b = h('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function deltaClass(d) {
  if (d == null || !Number.isFinite(d)) return '';
  return d < 0 ? 'neg' : d > 0 ? 'pos' : '';
}

const LEGEND = [
  ['W / Up', 'Accelerate'],
  ['S / Down', 'Brake and reverse'],
  ['A D / Left Right', 'Steer'],
  ['Space', 'Handbrake'],
  ['R', 'Restart'],
  ['Esc', 'Pause'],
];

const STUNT_LEGEND_EXTRA = ['In the air', 'steer to turn, accelerate and brake to tilt, Space + steer to roll'];
const STUNT_HINT = 'R  back to start · Esc  pause';
const STUNT_HINT_TIMED = 'R  restart run · Esc  pause';
const STUNT_NOTE_FREE = 'Free roam. No clock, no rules. R puts you back at the start.';
const STUNT_NOTE_TIMED = 'Reach the finish box as fast as you can. R restarts the run.';

const EXPLORE_HINT = 'W A S D move · Space / C up and down · mouse or arrows look · Shift fast · Esc menu';
const REPLAY_HINT = 'Space pause · \u2190 \u2192 skip 5 s · \u2191 \u2193 speed · F free camera · R restart · Esc menu';
const REPLAY_HINT_FREE = 'W A S D fly · mouse or arrows look · K pause · J L skip 5 s · , . speed · F car camera · Esc menu';
const EXPLORE_PROMPT = 'Click to look around with the mouse';

const DEFAULT_SETTINGS = { soundEnabled: true, volume: 0.6, waitForReady: false, unlockAll: false, carPower: 1, carTopSpeed: 1, carGripAssist: true };

const GRIP_HINT = 'Tyres and brakes grow with top speed, so a fast car does not slide. Turn off for a car that slides.';
const CAR_NOTE_STANDARD = 'Standard car. Times count for records and medals.';
const CAR_NOTE_CUSTOM = 'Custom car. Times are shown but not recorded, and there is no ghost.';

const MEDAL_ORDER = ['gold', 'silver', 'bronze'];
const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 };
const MEDAL_LABEL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

function medalBadge(medal, large) {
  const b = h('span', `medal-badge ${medal || 'none'}${large ? ' large' : ''}`);
  b.setAttribute('role', 'img');
  b.setAttribute('aria-label', medal ? `${MEDAL_LABEL[medal]} medal` : 'No medal');
  return b;
}

function padlock() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'padlock');
  svg.setAttribute('aria-hidden', 'true');
  const body = document.createElementNS(NS, 'rect');
  body.setAttribute('x', '5');
  body.setAttribute('y', '10.5');
  body.setAttribute('width', '14');
  body.setAttribute('height', '10');
  body.setAttribute('rx', '2');
  const shackle = document.createElementNS(NS, 'path');
  shackle.setAttribute('d', 'M8 10.5V7.5a4 4 0 0 1 8 0v3');
  shackle.setAttribute('fill', 'none');
  shackle.setAttribute('stroke', 'currentColor');
  shackle.setAttribute('stroke-width', '2.2');
  shackle.setAttribute('stroke-linecap', 'round');
  svg.append(shackle, body);
  return svg;
}

/** "Explore" and, when there is a demo, "Watch demo" with its time. Clicks and keys stay on these buttons. */
function cardActions(handlers, kind, id, demoTime) {
  const row = h('div', 'card-actions');
  const make = (label, aria, fn) => {
    const b = button(label, 'btn-card', (e) => {
      e.stopPropagation();
      fn();
    });
    b.setAttribute('aria-label', aria);
    // Space, Enter and arrows belong to the focused button: no card selection, no Start, no driving input.
    b.addEventListener('keydown', (e) => e.stopPropagation());
    return b;
  };
  row.append(make('Explore', 'Explore with a free camera', () => handlers.onExplore(kind, id)));
  if (demoTime != null && Number.isFinite(demoTime)) {
    row.append(make('Watch demo', 'Watch the demo run', () => handlers.onWatchDemo(kind, id)));
    row.append(h('span', 'demo-time', `Demo ${formatTime(demoTime)}`));
  }
  return row;
}

/** Settings controls. Returns the element and an update(settings) function. */
function createOptions(handlers, cls, withUnlock = false, withCar = false) {
  const el = h('div', 'options ' + cls);
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Options');
  // Keep Space and arrows for the focused control: no track selection, no driving input.
  el.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.stopPropagation();
  });

  function toggle(label, key) {
    const row = h('div', 'opt-row');
    const text = h('span', 'opt-label', label);
    const b = h('button', 'toggle', 'Off');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => {
      handlers.onSettingsChange({ [key]: b.getAttribute('aria-pressed') !== 'true' });
    });
    row.append(text, b);
    return { row, b };
  }

  // Car block (menu only): acceleration and top speed multipliers.
  let car = null;
  if (withCar) {
    const block = h('div', 'car-block');
    block.setAttribute('role', 'group');
    block.setAttribute('aria-label', 'Car');
    const head = h('div', 'opt-row car-head');
    const stdBtn = button('Standard', 'btn-mini', () => {
      if (stdBtn.getAttribute('aria-disabled') === 'true') return;
      handlers.onSettingsChange({ carPower: 1, carTopSpeed: 1 });
    });
    stdBtn.setAttribute('aria-label', 'Reset to the standard car');
    head.append(h('span', 'opt-label car-title', 'Car'), stdBtn);
    const slider = (label, key, scaled) => {
      const row = h('div', 'opt-row car-row');
      const input = h('input', 'slider');
      input.type = 'range';
      if (scaled) {
        // Acceleration: non-linear scale over positions 0..POS_MAX (see slider-scale.js).
        input.min = '0';
        input.max = String(POS_MAX);
        input.step = '1';
        input.value = String(powerToPosition(1));
        input.addEventListener('input', () => {
          handlers.onSettingsChange({ [key]: positionToPower(input.value) });
        });
        // Arrows move by whole value steps (0.25 below 5, 1 above), not by track positions.
        input.addEventListener('keydown', (e) => {
          const dir = e.code === 'ArrowRight' || e.code === 'ArrowUp' ? 1 : e.code === 'ArrowLeft' || e.code === 'ArrowDown' ? -1 : 0;
          if (!dir) return;
          e.preventDefault();
          handlers.onSettingsChange({ [key]: stepPower(positionToPower(input.value), dir) });
        });
      } else {
        input.min = String(TOP_SPEED_RANGE.min);
        input.max = String(TOP_SPEED_RANGE.max);
        input.step = String(TOP_SPEED_RANGE.step);
        input.value = '1';
        input.addEventListener('input', () => {
          handlers.onSettingsChange({ [key]: Number(input.value) });
        });
      }
      input.setAttribute('aria-label', label);
      const val = h('span', 'opt-value car-value', '');
      row.append(h('span', 'opt-label', label), input, val);
      return { row, input, val };
    };
    const power = slider('Acceleration', 'carPower', true);
    const top = slider('Top speed', 'carTopSpeed', false);
    const timeLine = h('div', 'opt-hint car-time', '');
    const grip = toggle('Grip assist', 'carGripAssist');
    grip.row.classList.add('car-grip');
    const gripHint = h('div', 'opt-hint car-grip-hint', GRIP_HINT);
    const note = h('div', 'opt-hint car-note', CAR_NOTE_STANDARD);
    block.append(head, power.row, top.row, timeLine, grip.row, gripHint, note);
    car = { block, stdBtn, power, top, timeLine, grip, gripHint, note };
  }

  const sound = toggle('Sound', 'soundEnabled');
  const volRow = h('div', 'opt-row');
  const slider = h('input', 'slider');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.step = '1';
  slider.setAttribute('aria-label', 'Volume');
  const volNum = h('span', 'opt-value', '');
  slider.addEventListener('input', () => {
    const v = Number(slider.value) / 100;
    volNum.textContent = String(Math.round(v * 100));
    handlers.onSettingsChange({ volume: v });
  });
  volRow.append(h('span', 'opt-label', 'Volume'), slider, volNum);
  const wait = toggle('Wait for me before the countdown', 'waitForReady');
  const hint = h('div', 'opt-hint', 'The race starts counting down only when you press Enter or accelerate.');
  const unlock = withUnlock ? toggle('Unlock all tracks', 'unlockAll') : null;
  if (car) el.append(car.block);
  el.append(sound.row, volRow, wait.row, hint);
  if (unlock) el.append(unlock.row);

  function setToggle(t, on) {
    t.b.setAttribute('aria-pressed', on ? 'true' : 'false');
    t.b.textContent = on ? 'On' : 'Off';
    t.b.classList.toggle('on', on);
  }

  // The race car and the stunt car gain speed differently, so the "reaches top
  // speed" hint depends on which tab is showing.
  let mode = 'race';
  let lastSettings = null;
  function setMode(m) {
    mode = m === 'stunt' ? 'stunt' : 'race';
    if (lastSettings) update(lastSettings);
  }

  function update(st) {
    lastSettings = st;
    if (car) {
      const t = normalizeTuning({ power: st.carPower, topSpeed: st.carTopSpeed });
      const std = isStandardTuning(t);
      const pos = String(powerToPosition(t.power));
      if (car.power.input.value !== pos) car.power.input.value = pos;
      car.timeLine.textContent = `Reaches top speed in ${formatTimeToTop(timeToTopSpeed(t.power, t.topSpeed, mode))}`;
      setToggle(car.grip, st.carGripAssist !== false);
      const noEffect = t.topSpeed <= 1;
      car.grip.row.classList.toggle('dimmed', noEffect);
      car.gripHint.classList.toggle('dimmed', noEffect);
      if (car.top.input.value !== String(t.topSpeed)) car.top.input.value = String(t.topSpeed);
      car.power.val.textContent = `×${t.power.toFixed(2)}`;
      car.top.val.textContent = `×${t.topSpeed.toFixed(2)} · ${Math.round(t.topSpeed * STANDARD_TOP_SPEED_KMH)} km/h`;
      car.power.input.setAttribute('aria-valuetext', car.power.val.textContent);
      car.top.input.setAttribute('aria-valuetext', car.top.val.textContent);
      car.stdBtn.classList.toggle('is-standard', std);
      car.stdBtn.setAttribute('aria-disabled', std ? 'true' : 'false');
      car.note.textContent = std ? CAR_NOTE_STANDARD : CAR_NOTE_CUSTOM;
      car.note.classList.toggle('custom', !std);
    }
    setToggle(sound, st.soundEnabled);
    setToggle(wait, st.waitForReady);
    if (unlock) setToggle(unlock, !!st.unlockAll);
    const pct = String(Math.round(st.volume * 100));
    if (slider.value !== pct) slider.value = pct;
    volNum.textContent = pct;
    volRow.classList.toggle('off', !st.soundEnabled);
  }
  return { el, update, setMode, unlockRow: unlock ? unlock.row : null, waitEls: [wait.row, hint] };
}

export function createUI(root, handlers) {
  root.classList.add('gl-root');
  let screen = 'menu';

  // ---------------------------------------------------------------- HUD
  const hud = h('div', 'hud hidden');
  const lapEl = h('div', 'hud-lap', '');
  const timerBox = h('div', 'hud-timer');
  const timeRow = h('div', 'hud-time-row');
  const timeEl = h('div', 'hud-time', '0.000');
  const deltaEl = h('div', 'hud-delta hidden', '');
  timeRow.append(timeEl, deltaEl);
  const bestEl = h('div', 'hud-best', '');
  timerBox.append(timeRow, bestEl);
  const speedWrap = h('div', 'hud-speed-wrap');
  const customEl = h('div', 'hud-custom hidden', '');
  const surfaceEl = h('div', 'hud-surface hidden', '');
  const altEl = h('div', 'hud-altitude hidden', '');
  const hintEl = h('div', 'hud-hint hidden', STUNT_HINT);
  const controlsEl = h('div', 'hud-controls hidden', '');
  const promptEl = h('div', 'hud-prompt hidden', EXPLORE_PROMPT);
  const replayBox = h('div', 'hud-replay hidden');
  const replayLabel = h('div', 'hud-replay-label', '');
  const replayRow = h('div', 'hud-replay-row');
  const replayPos = h('span', 'hud-replay-pos', '');
  const replaySpeed = h('span', 'hud-replay-speed hidden', '');
  const replayPaused = h('span', 'hud-replay-paused hidden', 'Paused');
  replayRow.append(replayPos, replaySpeed, replayPaused);
  const replayBar = h('div', 'hud-replay-bar');
  const replayFill = h('div', 'hud-replay-fill');
  replayBar.append(replayFill);
  const freeCamEl = h('div', 'hud-freecam hidden', 'Free camera');
  replayBox.append(replayLabel, replayRow, replayBar, freeCamEl);
  const speedBox = h('div', 'hud-speed');
  const speedEl = h('span', 'hud-speed-num', '0');
  speedBox.append(speedEl, h('span', 'hud-speed-unit', 'km/h'));
  speedWrap.append(customEl, surfaceEl, altEl, speedBox);
  const readyEl = h('div', 'hud-ready hidden', 'Press Enter or accelerate when ready');
  const countdownEl = h('div', 'hud-countdown hidden', '');
  const banners = h('div', 'hud-banners');
  const wrongEl = h('div', 'banner hidden', 'WRONG WAY');
  const missedEl = h('div', 'banner hidden', 'MISSED CHECKPOINT - GO BACK');
  banners.append(wrongEl, missedEl);
  const splitEl = h('div', 'split-flash');
  const splitLabel = h('div', 'split-label');
  const splitTime = h('span', 'split-time');
  const splitDelta = h('span', 'split-delta');
  const splitRow = h('div', 'split-row');
  splitRow.append(splitTime, splitDelta);
  splitEl.append(splitLabel, splitRow);
  const msgEl = h('div', 'flash-message');
  // msgEl lives in the root, not the HUD, so a message (e.g. a loading error) also shows over the menu.
  hud.append(lapEl, hintEl, timerBox, replayBox, speedWrap, controlsEl, promptEl, countdownEl, readyEl, banners, splitEl);

  // cached state for updateHud
  const cache = {};
  function setText(key, el, value) {
    if (cache[key] !== value) {
      cache[key] = value;
      el.textContent = value;
    }
  }
  function setHidden(key, el, hidden) {
    if (cache[key] !== hidden) {
      cache[key] = hidden;
      el.classList.toggle('hidden', hidden);
    }
  }

  // ------------------------------------------------------------ Options
  let settings = { ...DEFAULT_SETTINGS };
  const menuOptions = createOptions(handlers, 'menu-options', true, true);
  const pauseOptions = createOptions(handlers, 'pause-options');
  menuOptions.update(settings);
  pauseOptions.update(settings);

  // --------------------------------------------------------------- Menu
  const menu = h('div', 'overlay menu hidden');
  const menuPanel = h('div', 'panel menu-panel');
  menu.append(menuPanel);
  let menuTracks = [];
  let selectedId = null;
  let pendingClear = null;
  let pendingTimer = 0;

  function resetPendingClear() {
    clearTimeout(pendingTimer);
    pendingClear = null;
  }

  let listScroll = 0;

  function isSelectable(t) {
    return !t.locked;
  }

  // Stunt tab state. The chosen tab is remembered for the life of the page.
  let worlds = [];
  let selectedWorldId = null;
  let activeTab = 'race';
  let stuntTimed = false; // free roam / timed run choice, kept while the page is open

  function currentTab() {
    return worlds.length > 0 && activeTab === 'stunt' ? 'stunt' : 'race';
  }

  function startSelected() {
    if (currentTab() === 'stunt') {
      const w = worlds.find((x) => x.id === selectedWorldId);
      if (w) handlers.onStartStunt(w.id, stuntTimed && !!w.timed);
      return;
    }
    const t = menuTracks.find((x) => x.id === selectedId);
    if (t && isSelectable(t)) handlers.onStart(t.id);
  }

  function setTab(tab, focus) {
    if (activeTab === tab) return;
    activeTab = tab;
    resetPendingClear();
    renderMenu();
    if (focus) {
      const again = menuPanel.querySelector('.tab.active');
      if (again) again.focus({ preventScroll: true });
    }
    scrollSelectedIntoView();
  }

  function renderTabs() {
    const bar = h('div', 'tabs');
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', 'Game mode');
    const cur = currentTab();
    const defs = [['race', 'Race'], ['stunt', 'Stunt']];
    for (const [id, label] of defs) {
      const on = cur === id;
      const b = h('button', 'tab' + (on ? ' active' : ''), label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      b.addEventListener('click', () => setTab(id, true));
      b.addEventListener('keydown', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation(); // not a steering input
          setTab(id === 'race' ? 'stunt' : 'race', true);
        }
      });
      bar.append(b);
    }
    return bar;
  }

  function renderWorldList() {
    const list = h('div', 'track-list');
    for (const w of worlds) {
      const sel = w.id === selectedWorldId;
      const card = h('div', 'card' + (sel ? ' selected' : ''));
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-pressed', sel ? 'true' : 'false');
      const select = () => {
        if (selectedWorldId === w.id) return;
        selectedWorldId = w.id;
        renderMenu();
        const again = menuPanel.querySelector('.card.selected');
        if (again) again.focus({ preventScroll: true });
      };
      card.addEventListener('click', select);
      card.addEventListener('keydown', (e) => {
        if (e.code === 'Space') { e.preventDefault(); select(); }
      });
      const info = h('div', 'card-info');
      info.append(
        h('div', 'card-name', w.name),
        h('div', 'card-meta', w.description),
      );
      const side = h('div', 'card-side');
      if (w.timed) {
        info.append(targetsLine(w.timed));
        const hasBest = w.timed.bestTime != null;
        side.append(medalBadge(w.timed.medal, false));
        side.append(h('div', 'card-best' + (hasBest ? '' : ' none'), hasBest ? formatTime(w.timed.bestTime) : 'No time yet'));
        if (hasBest) {
          const key = 'stunt:' + w.id;
          const confirming = pendingClear === key;
          const clr = h('button', 'btn-clear' + (confirming ? ' confirming' : ''),
            confirming ? 'Click again to confirm' : 'Clear time');
          clr.type = 'button';
          clr.addEventListener('click', (e) => {
            e.stopPropagation();
            if (pendingClear === key) {
              resetPendingClear();
              handlers.onClearStuntRecord(w.id);
            } else {
              resetPendingClear();
              pendingClear = key;
              pendingTimer = setTimeout(() => { pendingClear = null; renderMenu(); }, 3000);
              renderMenu();
              const again = menuPanel.querySelector('.btn-clear.confirming');
              if (again) again.focus({ preventScroll: true });
            }
          });
          clr.addEventListener('keydown', (e) => e.stopPropagation());
          side.append(clr);
        }
      } else {
        side.append(h('div', 'card-best', `${w.blockCount} blocks`));
      }
      info.append(cardActions(handlers, 'stunt', w.id, w.demoTime));
      card.append(info, side);
      list.append(card);
    }
    return list;
  }

  function renderModeSwitch(world) {
    const hasTimed = !!(world && world.timed);
    const timedOn = stuntTimed && hasTimed;
    const wrap = h('div', 'mode-switch-wrap');
    const group = h('div', 'mode-switch');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Stunt mode');
    // Keep Space and arrows for the focused control.
    group.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.stopPropagation();
    });
    const defs = [[false, 'Free roam'], [true, 'Timed run']];
    for (const [isTimed, label] of defs) {
      const on = isTimed === timedOn;
      const b = h('button', 'seg' + (on ? ' on' : ''), label);
      b.type = 'button';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (isTimed && !hasTimed) {
        b.disabled = true;
        b.title = 'This world has no timed run';
      }
      b.addEventListener('click', () => {
        if (stuntTimed === isTimed) return;
        stuntTimed = isTimed;
        renderMenu();
        const again = menuPanel.querySelector('.mode-switch .seg.on');
        if (again) again.focus({ preventScroll: true });
      });
      group.append(b);
    }
    wrap.append(group);
    if (!hasTimed) wrap.append(h('div', 'mode-hint', 'This world has no timed run.'));
    return wrap;
  }

  function scrollSelectedIntoView() {
    const el = menuPanel.querySelector('.card.selected');
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }

  function targetsLine(t) {
    const line = h('div', 'card-targets');
    const rank = t.medal ? MEDAL_RANK[t.medal] : 0;
    MEDAL_ORDER.forEach((m, i) => {
      if (i > 0) line.append(document.createTextNode(' · '));
      const earned = rank >= MEDAL_RANK[m];
      const span = h('span', `target ${m}${earned ? ' earned' : ''}`,
        `${MEDAL_LABEL[m]} ${formatTime(t.medals ? t.medals[m] : null)}`);
      if (earned) span.title = `${MEDAL_LABEL[m]} earned`;
      line.append(span);
    });
    return line;
  }

  function renderMenu() {
    const prevList = menuPanel.querySelector('.track-list');
    if (prevList) listScroll = prevList.scrollTop;
    const panelScroll = menuPanel.scrollTop;
    const stunt = currentTab() === 'stunt';
    menuPanel.replaceChildren();
    menuPanel.append(
      h('h1', 'title', 'Ghost Lap'),
      h('p', 'tagline', 'Race the clock. Beat your own ghost.'),
    );
    if (worlds.length > 0) menuPanel.append(renderTabs());
    menuOptions.setMode(stunt ? 'stunt' : 'race');
    if (menuOptions.unlockRow) menuOptions.unlockRow.classList.toggle('hidden', stunt);
    for (const el of menuOptions.waitEls) el.classList.toggle('hidden', stunt);
    const list = stunt ? renderWorldList() : h('div', 'track-list');
    for (const t of stunt ? [] : menuTracks) {
      const locked = !isSelectable(t);
      const card = h('div', 'card' + (t.id === selectedId ? ' selected' : '') + (locked ? ' locked' : ''));
      card.tabIndex = locked ? -1 : 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-pressed', t.id === selectedId ? 'true' : 'false');
      if (locked) card.setAttribute('aria-disabled', 'true');
      const select = () => {
        if (locked || selectedId === t.id) return;
        selectedId = t.id;
        resetPendingClear();
        renderMenu();
        const again = menuPanel.querySelector('.card.selected');
        if (again) again.focus({ preventScroll: true });
      };
      card.addEventListener('click', select);
      card.addEventListener('keydown', (e) => {
        if (e.code === 'Space') { e.preventDefault(); select(); }
      });
      const info = h('div', 'card-info');
      const nameRow = h('div', 'card-name-row');
      if (locked) nameRow.append(padlock());
      nameRow.append(h('div', 'card-name', t.name));
      info.append(
        nameRow,
        h('div', 'card-meta', `${t.laps} ${t.laps === 1 ? 'lap' : 'laps'} · ${Math.round(t.lengthM)} m`),
        locked ? h('div', 'card-hint', t.lockedHint || 'Locked') : targetsLine(t),
        cardActions(handlers, 'race', t.id, t.demoTime),
      );
      const side = h('div', 'card-side');
      const hasBest = t.bestTime != null;
      if (!locked) side.append(medalBadge(t.medal, false));
      side.append(h('div', 'card-best' + (hasBest ? '' : ' none'), hasBest ? formatTime(t.bestTime) : 'No record yet'));
      if (hasBest && !locked) {
        const confirming = pendingClear === t.id;
        const clr = h('button', 'btn-clear' + (confirming ? ' confirming' : ''),
          confirming ? 'Click again to confirm' : 'Clear record');
        clr.type = 'button';
        clr.addEventListener('click', (e) => {
          e.stopPropagation();
          if (pendingClear === t.id) {
            resetPendingClear();
            handlers.onClearRecord(t.id);
          } else {
            resetPendingClear();
            pendingClear = t.id;
            pendingTimer = setTimeout(() => { pendingClear = null; renderMenu(); }, 3000);
            renderMenu();
            const again = menuPanel.querySelector('.card.selected .btn-clear, .btn-clear.confirming');
            if (again) again.focus({ preventScroll: true });
          }
        });
        clr.addEventListener('keydown', (e) => e.stopPropagation());
        side.append(clr);
      }
      card.append(info, side);
      list.append(card);
    }
    menuPanel.append(list);
    list.scrollTop = listScroll;
    if (stunt) {
      const sw = worlds.find((x) => x.id === selectedWorldId);
      const timedOn = stuntTimed && !!(sw && sw.timed);
      menuPanel.append(renderModeSwitch(sw));
      menuPanel.append(h('p', 'stunt-note', timedOn ? STUNT_NOTE_TIMED : STUNT_NOTE_FREE));
    }
    menuPanel.append(menuOptions.el);
    const start = button('Start', 'btn primary', startSelected);
    start.dataset.role = 'default';
    menuPanel.append(start);
    const legend = h('div', 'legend');
    for (const [k, v] of stunt ? [...LEGEND, STUNT_LEGEND_EXTRA] : LEGEND) {
      const item = h('div', 'legend-item');
      item.append(h('kbd', null, k), h('span', null, v));
      legend.append(item);
    }
    menuPanel.append(legend);
    menuPanel.scrollTop = panelScroll;
  }

  // -------------------------------------------------------------- Pause
  const pause = h('div', 'overlay pause hidden');
  const pausePanel = h('div', 'panel small-panel');
  const resumeBtn = button('Resume', 'btn primary', () => handlers.onResume());
  const restartBtn = button('Restart', 'btn', () => handlers.onRestart());
  const pauseCarEl = h('div', 'pause-car hidden', '');
  pausePanel.append(
    h('h2', 'panel-title', 'Paused'),
    resumeBtn,
    pauseCarEl,
    pauseOptions.el,
    restartBtn,
    button('Quit to menu', 'btn', () => handlers.onQuit()),
  );
  pause.append(pausePanel);

  // ------------------------------------------------------------ Results
  const results = h('div', 'overlay results hidden');
  const resultsPanel = h('div', 'panel results-panel');
  results.append(resultsPanel);
  let retryBtn = null;

  function renderResults(d) {
    resultsPanel.replaceChildren();
    resultsPanel.append(h('div', 'results-track', d.trackName));
    resultsPanel.append(h('div', 'results-total', formatTime(d.totalTime)));
    const unranked = d.unranked === true;
    if (unranked) {
      resultsPanel.append(h('div', 'results-unranked', 'Custom car · time not recorded'));
    } else if (d.isNewBest) resultsPanel.append(h('div', 'new-record', 'NEW RECORD'));
    if (!unranked && d.previousBestTime != null) {
      const diff = d.totalTime - d.previousBestTime;
      const prev = h('div', 'results-prev');
      prev.append(
        document.createTextNode(`Previous best ${formatTime(d.previousBestTime)}  `),
      );
      prev.append(h('span', 'delta ' + deltaClass(diff), formatDelta(diff)));
      resultsPanel.append(prev);
    }
    const medalBox = h('div', 'results-medal' + (d.medal ? ' ' + d.medal : ' none'));
    if (unranked) {
      // no medal, no next-medal line
    } else if (d.medal) {
      medalBox.append(medalBadge(d.medal, true), h('div', 'results-medal-name', `${MEDAL_LABEL[d.medal]} medal`));
    } else {
      medalBox.append(h('div', 'results-medal-name', 'No medal'));
    }
    if (!unranked) resultsPanel.append(medalBox);
    const next = d.nextMedal
      ? `${MEDAL_LABEL[d.nextMedal.medal]} in ${formatTime(d.nextMedal.time)} — ${(d.totalTime - d.nextMedal.time).toFixed(3)} s to find`
      : 'Gold earned';
    if (!unranked) resultsPanel.append(h('div', 'results-next', next));
    if (d.unlockedTrackName) {
      resultsPanel.append(h('div', 'results-unlock', `Unlocked: ${d.unlockedTrackName}`));
    }
    if (d.rows && d.rows.length > 0) {
    const wrap = h('div', 'table-wrap');
    const table = h('table', 'results-table');
    const head = h('tr');
    for (const c of ['', 'Time', 'Best', 'Delta']) head.append(h('th', null, c));
    const thead = h('thead');
    thead.append(head);
    const tbody = h('tbody');
    for (const r of d.rows) {
      const tr = h('tr');
      tr.append(
        h('td', 'lbl', r.label),
        h('td', null, formatTime(r.time)),
        h('td', 'dim', formatTime(r.bestTime)),
        h('td', 'delta ' + deltaClass(r.delta), formatDelta(r.delta)),
      );
      tbody.append(tr);
    }
    table.append(thead, tbody);
    wrap.append(table);
    resultsPanel.append(wrap);
    }
    const btns = h('div', 'btn-row');
    retryBtn = button('Retry', 'btn primary', () => handlers.onRestart());
    btns.append(retryBtn, button('Menu', 'btn', () => handlers.onQuit()));
    resultsPanel.append(btns);
  }

  // ------------------------------------------------------------ Loading
  const loading = h('div', 'loading hidden');
  loading.setAttribute('role', 'status');
  loading.setAttribute('aria-live', 'polite');
  const loadingText = h('div', 'loading-text', '');
  loading.append(h('div', 'loading-spinner'), loadingText);
  let loadingVisible = false;

  root.append(hud, menu, pause, results, msgEl, loading);

  // Enter is handled through Input -> confirm(); stop a focused button from
  // also firing its native click on Enter.
  root.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && e.target instanceof HTMLElement && e.target.closest('button, .card')) {
      e.preventDefault();
    }
  });
  // Up/Down choose a track on the menu.
  window.addEventListener('keydown', (e) => {
    if (screen !== 'menu' || loadingVisible) return;
    if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
    const t = e.target;
    if (t instanceof HTMLElement && t.closest('.options, .mode-switch')) return;
    if (currentTab() === 'stunt') {
      const n = worlds.length;
      const i = worlds.findIndex((x) => x.id === selectedWorldId);
      const j = e.code === 'ArrowDown' ? (i + 1) % n : (i < 0 ? 0 : (i + n - 1) % n);
      selectedWorldId = worlds[j].id;
      renderMenu();
      scrollSelectedIntoView();
      return;
    }
    if (menuTracks.length === 0) return;
    const i = menuTracks.findIndex((x) => x.id === selectedId);
    const n = menuTracks.length;
    const step = e.code === 'ArrowDown' ? 1 : n - 1;
    let next = -1;
    for (let k = 1; k <= n; k++) {
      const j = (((i < 0 ? (step === 1 ? -1 : 0) : i) + step * k) % n + n) % n;
      if (isSelectable(menuTracks[j])) { next = j; break; }
    }
    if (next < 0) return;
    selectedId = menuTracks[next].id;
    resetPendingClear();
    renderMenu();
    scrollSelectedIntoView();
  });

  function hideOverlays() {
    menu.classList.add('hidden');
    pause.classList.add('hidden');
    results.classList.add('hidden');
  }

  function clearFlashes() {
    splitEl.classList.remove('show');
    msgEl.classList.remove('show');
  }

  function restartAnim(el) {
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  return {
    get screen() { return screen; },

    showMenu(tracks) {
      menuTracks = tracks.slice();
      if (!menuTracks.some((t) => t.id === selectedId && isSelectable(t))) {
        const first = menuTracks.find(isSelectable);
        selectedId = first ? first.id : null;
      }
      if (screen !== 'menu') resetPendingClear();
      screen = 'menu';
      hud.classList.add('hidden');
      clearFlashes();
      hideOverlays();
      renderMenu();
      menu.classList.remove('hidden');
      scrollSelectedIntoView();
    },

    showHud() {
      screen = 'hud';
      hideOverlays();
      clearFlashes();
      hud.classList.remove('hidden');
    },

    showPause() {
      screen = 'pause';
      hideOverlays();
      hud.classList.remove('hidden');
      pause.classList.remove('hidden');
    },

    showResults(data) {
      screen = 'results';
      hideOverlays();
      hud.classList.add('hidden');
      clearFlashes();
      renderResults(data);
      results.classList.remove('hidden');
    },

    updateHud(s) {
      const mode = s.mode === 'stunt' || s.mode === 'explore' || s.mode === 'replay' ? s.mode : 'race';
      const stunt = mode === 'stunt';
      const explore = mode === 'explore';
      const replay = mode === 'replay' && !!s.replay;
      const timed = stunt && s.timed === true;
      const hasAlt = Number.isFinite(s.altitude);
      const customLabel = !explore && !replay && typeof s.customCar === 'string' && s.customCar !== '' ? s.customCar : null;
      setHidden('customHidden', customEl, customLabel == null);
      if (customLabel != null) setText('custom', customEl, customLabel);
      if (cache.pauseCustom !== customLabel) {
        cache.pauseCustom = customLabel;
        pauseCarEl.classList.toggle('hidden', customLabel == null);
        if (customLabel != null) pauseCarEl.textContent = customLabel;
      }
      setText('speed', speedEl, String(Math.round(Math.max(0, Number.isFinite(s.speedKmh) ? s.speedKmh : 0))));
      setText('restartLabel', restartBtn, stunt ? (timed ? 'Restart run' : 'Back to start') : 'Restart');
      setHidden('restartHidden', restartBtn, explore);
      setHidden('speedBoxHidden', speedBox, explore);
      setHidden('altHidden', altEl, !(stunt || explore || (replay && hasAlt)));
      setHidden('hintHidden', hintEl, !stunt);
      setHidden('lapHidden', lapEl, mode !== 'race');
      setHidden('timerHidden', timerBox, !(mode === 'race' || timed));
      setHidden('controlsHidden', controlsEl, !(explore || replay));
      setHidden('promptHidden', promptEl, !(explore && !(s.explore && s.explore.mouseCaptured)));
      setHidden('replayHidden', replayBox, !replay);

      if (stunt || explore || (replay && hasAlt)) {
        const alt = hasAlt ? Math.max(0, Math.round(s.altitude)) : 0;
        setText('alt', altEl, `Height ${alt} m`);
      }
      if (explore || replay) setText('controls', controlsEl, explore ? EXPLORE_HINT : s.replay.freeCamera ? REPLAY_HINT_FREE : REPLAY_HINT);
      if (replay) {
        const r = s.replay;
        setText('replayLabel', replayLabel, r.label || '');
        setText('replayPos', replayPos, `${formatClock(r.time)} / ${formatClock(r.duration)}`);
        const showSpeed = Number.isFinite(r.speed) && r.speed !== 1;
        setHidden('replaySpeedHidden', replaySpeed, !showSpeed);
        if (showSpeed) setText('replaySpeed', replaySpeed, `\u00d7${r.speed}`);
        setHidden('replayPausedHidden', replayPaused, !r.paused);
        setHidden('freeCamHidden', freeCamEl, !r.freeCamera);
        const frac = r.duration > 0 && Number.isFinite(r.time) ? Math.min(1, Math.max(0, r.time / r.duration)) : 0;
        const bar = `scaleX(${frac.toFixed(4)})`;
        if (cache.replayBar !== bar) {
          cache.replayBar = bar;
          replayFill.style.transform = bar;
        }
      }

      if (stunt || explore || replay) {
        if (stunt) setText('hint', hintEl, timed ? STUNT_HINT_TIMED : STUNT_HINT);
        if (timed) {
          const pre = s.phase === 'countdown';
          setText('time', timeEl, formatTime(pre ? 0 : s.time));
          setText('best', bestEl, s.bestTime != null ? `Best ${formatTime(s.bestTime)}` : '');
          const counting = pre && s.countdown > 0;
          setHidden('cdHidden', countdownEl, !counting);
          if (counting) setText('cd', countdownEl, String(Math.ceil(s.countdown)));
        } else {
          setHidden('cdHidden', countdownEl, true);
        }
        setHidden('deltaHidden', deltaEl, true);
        setHidden('readyHidden', readyEl, true);
        setHidden('surfaceHidden', surfaceEl, true);
        setHidden('wrong', wrongEl, true);
        setHidden('missed', missedEl, true);
        return;
      }
      const pre = s.phase === 'countdown' || s.phase === 'ready';
      setText('time', timeEl, formatTime(pre ? 0 : s.time));
      setText('lap', lapEl, `Lap ${s.lap}/${s.totalLaps}`);
      setText('best', bestEl, s.bestTime != null ? `Best ${formatTime(s.bestTime)}` : '');
      const hasDelta = s.liveDelta != null && Number.isFinite(s.liveDelta) && !pre;
      setHidden('deltaHidden', deltaEl, !hasDelta);
      if (hasDelta) {
        setText('delta', deltaEl, formatDelta(s.liveDelta));
        const cls = 'hud-delta ' + deltaClass(s.liveDelta);
        if (cache.deltaCls !== cls) {
          cache.deltaCls = cls;
          deltaEl.className = cls + (cache.deltaHidden ? ' hidden' : '');
        }
      }
      const counting = s.phase === 'countdown' && s.countdown > 0;
      setHidden('cdHidden', countdownEl, !counting);
      if (counting) setText('cd', countdownEl, String(Math.ceil(s.countdown)));
      setHidden('readyHidden', readyEl, s.phase !== 'ready');
      const surf = s.surface && s.surface !== 'Tarmac' ? s.surface : null;
      setHidden('surfaceHidden', surfaceEl, surf == null);
      if (surf != null) setText('surface', surfaceEl, surf);
      setHidden('wrong', wrongEl, !s.wrongWay);
      setHidden('missed', missedEl, !s.missedCheckpoint);
    },

    setSettings(next) {
      settings = { ...settings, ...next };
      menuOptions.update(settings);
      pauseOptions.update(settings);
    },

    flashSplit(split) {
      splitLabel.textContent = split.label;
      splitTime.textContent = formatTime(split.time);
      splitDelta.textContent = split.delta != null ? formatDelta(split.delta) : '';
      splitDelta.className = 'split-delta ' + deltaClass(split.delta);
      restartAnim(splitEl);
    },

    flashMessage(text) {
      msgEl.textContent = text;
      // Short calls ("GO!") stay big; a sentence gets a smaller, longer-lived style.
      msgEl.classList.toggle('notice', String(text).length > 8);
      restartAnim(msgEl);
    },

    setWorlds(list) {
      worlds = Array.isArray(list) ? list.slice() : [];
      if (!worlds.some((w) => w.id === selectedWorldId)) {
        selectedWorldId = worlds.length ? worlds[0].id : null;
      }
      if (screen === 'menu') renderMenu();
    },

    showLoading(text) {
      loadingVisible = text != null;
      if (loadingVisible) loadingText.textContent = String(text);
      loading.classList.toggle('hidden', !loadingVisible);
    },

    confirm() {
      if (loadingVisible) return;
      if (screen === 'menu') {
        startSelected();
      } else if (screen === 'pause') {
        handlers.onResume();
      } else if (screen === 'results') {
        handlers.onRestart();
      }
    },
  };
}
