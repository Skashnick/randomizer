/* ══════════════════════════════════════════════════════
   Рандомайзер — логика
   ══════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ───────────── сохранение ───────────── */

  const STORE_KEY = 'randomyzer.v1';
  const defaults = {
    mode: 'wheel',
    sound: true,
    wheel: { items: [], removeWinner: true },
    picker: { items: [], noRepeat: false },
    dice: { sides: 6, count: 1 }
  };

  let state;
  let firstRun = false;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    firstRun = !raw;
    state = Object.assign({}, defaults, JSON.parse(raw || '{}'));
    state.wheel = Object.assign({}, defaults.wheel, state.wheel);
    state.picker = Object.assign({}, defaults.picker, state.picker);
    state.dice = Object.assign({}, defaults.dice, state.dice);
    if (!Array.isArray(state.wheel.items)) state.wheel.items = [];
    if (!Array.isArray(state.picker.items)) state.picker.items = [];
  } catch (e) {
    firstRun = true;
    state = JSON.parse(JSON.stringify(defaults));
  }

  // при первом визите показываем, как это работает
  if (firstRun) {
    state.wheel.items = ['Аня', 'Марк', 'Лиза', 'Тимур', 'Соня', 'Кирилл'];
    state.picker.items = ['Пицца', 'Суши', 'Паста', 'Бургеры', 'Шаурма', 'Домашний суп'];
  }

  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* приватный режим */ }
    }, 120);
  }

  /* ───────────── случайность ───────────── */

  const randBuf = new Uint32Array(1);
  function randInt(n) {
    if (n <= 1) return 0;
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do {
      crypto.getRandomValues(randBuf);
      x = randBuf[0];
    } while (x >= limit);
    return x % n;
  }
  const pickRandom = (arr) => arr[randInt(arr.length)];

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ───────────── звук ───────────── */

  const Sound = {
    ctx: null,
    on: state.sound !== false,
    ensure() {
      if (!this.on) return null;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { this.on = false; return null; }
        try { this.ctx = new AC(); } catch (e) { this.on = false; return null; }
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    tone(freq, dur, type, gain) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain || 0.1, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.08));
      osc.connect(amp).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + (dur || 0.08) + 0.02);
    },
    tick(intensity) {
      if (!this.on) return;
      const v = 0.045 + 0.09 * (intensity || 1);
      this.tone(760 + randInt(420), 0.05, 'square', v);
    },
    ding() {
      if (!this.on) return;
      this.tone(784, 0.22, 'sine', 0.12);
      setTimeout(() => this.tone(1174, 0.3, 'sine', 0.1), 90);
      setTimeout(() => this.tone(1568, 0.36, 'sine', 0.07), 180);
    },
    thump() {
      if (!this.on) return;
      this.tone(140, 0.16, 'triangle', 0.14);
    }
  };

  /* ───────────── конфетти ───────────── */

  const Confetti = (() => {
    const canvas = $('#confetti');
    const ctx = canvas.getContext('2d');
    let parts = [];
    let raf = 0;
    let dpr = 1;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(innerWidth * dpr);
      canvas.height = Math.floor(innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();

    const COLORS = ['#8b6bff', '#29d3e8', '#ffb545', '#35e0a1', '#ff6b81', '#ffffff'];

    function burst(x, y, count) {
      if (reduceMotion) return;
      const n = count || 70;
      for (let i = 0; i < n; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 4 + Math.random() * 9;
        parts.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 5,
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.35,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          life: 1
        });
      }
      if (!raf) raf = requestAnimationFrame(loop);
    }

    function loop() {
      raf = 0;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.vy += 0.28;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        p.life -= 0.011;
        if (p.life <= 0 || p.y > innerHeight + 40) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.4));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (parts.length) raf = requestAnimationFrame(loop);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    }

    function fromEl(el, count) {
      if (!el) return;
      const r = el.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height / 2, count);
    }

    return { fromEl };
  })();

  /* ───────────── вкладки ───────────── */

  const tabs = $$('.tab');
  const views = $$('.view');

  function setMode(mode, focusTab) {
    state.mode = mode;
    if (location.hash !== '#' + mode) {
      try { history.replaceState(null, '', '#' + mode); } catch (e) { /* file:// */ }
    }
    tabs.forEach((t) => {
      const active = t.dataset.mode === mode;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.tabIndex = active ? 0 : -1;
      if (active && focusTab) t.focus();
    });
    views.forEach((v) => {
      const active = v.id === 'panel-' + mode;
      v.classList.toggle('is-active', active);
      v.hidden = !active;
    });
    save();
    if (mode === 'wheel') requestAnimationFrame(() => { resizeWheel(); drawWheel(); });
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.mode));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const i = tabs.indexOf(tab);
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      setMode(next.dataset.mode, true);
    });
  });

  /* ───────────── звук: кнопка ───────────── */

  const soundToggle = $('#soundToggle');
  function syncSoundBtn() {
    soundToggle.setAttribute('aria-pressed', Sound.on ? 'true' : 'false');
    soundToggle.title = Sound.on ? 'Выключить звук' : 'Включить звук';
  }
  soundToggle.addEventListener('click', () => {
    Sound.on = !Sound.on;
    state.sound = Sound.on;
    syncSoundBtn();
    save();
    if (Sound.on) Sound.tick(1.2);
  });
  syncSoundBtn();

  /* ══════════════ КОЛЕСО ══════════════ */

  const WHEEL_COLORS = [
    '#8b6bff', '#29d3e8', '#ffb545', '#ff6b81',
    '#35e0a1', '#5b8cff', '#e879f9', '#f97316',
    '#4dd4ac', '#a78bfa', '#38bdf8', '#facc15'
  ];

  const canvas = $('#wheel');
  const ctx = canvas.getContext('2d');
  const spinBtn = $('#spin');
  const wheelListEl = $('#wheelList');
  const wheelCountEl = $('#wheelCount');
  const wheelResultEl = $('#wheelResult');
  const wheelWinnerEl = $('#wheelWinner');
  const wheelHintEl = $('#wheelHint');
  const wheelHistoryEl = $('#wheelHistory');
  const wheelHistoryListEl = $('#wheelHistoryList');
  const removeWinnerEl = $('#wheelRemoveWinner');

  let wheelSize = 640;
  let rotation = -Math.PI / 2; // старт: первый сектор сверху
  let spinning = false;
  let wheelHistory = [];

  function resizeWheel() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    wheelSize = rect.width;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function sectorColor(i) {
    return WHEEL_COLORS[i % WHEEL_COLORS.length];
  }

  function drawWheel() {
    const items = state.wheel.items;
    const size = wheelSize;
    const cx = size / 2;
    const cy = size / 2;
    const R = size / 2 - 10;
    const n = items.length;

    ctx.clearRect(0, 0, size, size);

    // внешнее кольцо
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R + 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.restore();

    if (!n) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fill();
      ctx.setLineDash([10, 12]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.stroke();
      ctx.restore();
      return;
    }

    const seg = (Math.PI * 2) / n;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);

    for (let i = 0; i < n; i++) {
      const start = i * seg;
      const end = start + seg;
      const color = sectorColor(i);

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, start, end);
      ctx.closePath();

      const g = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, R);
      g.addColorStop(0, shade(color, 1.22));
      g.addColorStop(1, shade(color, 0.82));
      ctx.fillStyle = g;
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(7,7,14,0.55)';
      ctx.stroke();

      // блик по внешнему краю
      ctx.beginPath();
      ctx.arc(0, 0, R - 3, start + 0.03, end - 0.03);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.stroke();
    }

    // подписи
    const maxFont = Math.max(11, Math.min(23, size * 0.038));
    const fontSize = n > 16 ? Math.max(9, maxFont * 0.72) : n > 10 ? maxFont * 0.85 : maxFont;
    ctx.font = '700 ' + fontSize + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(8,8,18,0.92)';
    const tau = Math.PI * 2;

    for (let i = 0; i < n; i++) {
      const mid = i * seg + seg / 2;
      let screen = (mid + rotation) % tau;
      if (screen < 0) screen += tau;
      const upsideDown = screen > Math.PI / 2 && screen < (Math.PI * 3) / 2;

      ctx.save();
      ctx.rotate(mid + (upsideDown ? Math.PI : 0));
      const label = fitText(ctx, items[i], R * 0.66);
      if (upsideDown) {
        ctx.textAlign = 'left';
        ctx.fillText(label, -(R - 16), 0);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(label, R - 16, 0);
      }
      ctx.restore();
    }

    ctx.restore();

    // центр: тёмная подложка под кнопку
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(46, size * 0.105), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7,7,14,0.98)';
    ctx.fill();
    ctx.restore();
  }

  function shade(hex, k) {
    const num = parseInt(hex.slice(1), 16);
    let r = (num >> 16) & 255;
    let g = (num >> 8) & 255;
    let b = num & 255;
    r = Math.min(255, Math.round(r * k));
    g = Math.min(255, Math.round(g * k));
    b = Math.min(255, Math.round(b * k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function fitText(context, text, maxWidth) {
    if (context.measureText(text).width <= maxWidth) return text;
    let out = text;
    while (out.length > 1 && context.measureText(out + '…').width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  function winnerIndex() {
    const n = state.wheel.items.length;
    if (!n) return -1;
    const seg = (Math.PI * 2) / n;
    const tau = Math.PI * 2;
    let local = (-Math.PI / 2 - rotation) % tau;
    if (local < 0) local += tau;
    return Math.floor(local / seg) % n;
  }

  function setHint() {
    const n = state.wheel.items.length;
    if (spinning) return;
    if (n === 0) wheelHintEl.textContent = 'Добавьте участников — и нажмите «Крутить»';
    else if (n === 1) wheelHintEl.textContent = 'Один участник — добавите ещё, чтобы стало интереснее';
    else wheelHintEl.textContent = 'Нажмите «Крутить» — случай выберет одного из ' + n;
  }

  function spin() {
    const n = state.wheel.items.length;
    if (spinning || n === 0) return;

    Sound.ensure();
    spinning = true;
    spinBtn.classList.add('is-spinning');
    spinBtn.disabled = true;
    wheelResultEl.hidden = true;
    canvas.classList.add('dim');

    const duration = reduceMotion ? 700 : 4200 + randInt(1400);
    const start = rotation;
    const turns = (n === 1 ? 3 : 5) + randInt(4);
    const delta = turns * Math.PI * 2 + (Math.PI * 2) / n * (0.15 + Math.random() * 0.7);
    const t0 = performance.now();
    let lastSector = -1;

    if (Sound.on) Sound.tone(220, 0.18, 'sawtooth', 0.05);

    function frame(now) {
      const t = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 5);
      rotation = start + delta * eased;
      drawWheel();

      const velocity = Math.pow(1 - t, 4);
      const idx = Math.floor(((-Math.PI / 2 - rotation) / ((Math.PI * 2) / n) % n + n) % n);
      if (idx !== lastSector) {
        lastSector = idx;
        if (Sound.on && (velocity > 0.03 || Math.random() < 0.4)) Sound.tick(velocity);
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        rotation %= Math.PI * 2;
        drawWheel();
        finishSpin();
      }
    }
    requestAnimationFrame(frame);
  }

  function finishSpin() {
    spinning = false;
    spinBtn.classList.remove('is-spinning');
    spinBtn.disabled = false;
    canvas.classList.remove('dim');

    const items = state.wheel.items;
    const idx = winnerIndex();
    if (idx < 0 || !items[idx]) { setHint(); return; }

    const winner = items[idx];
    wheelWinnerEl.textContent = winner;
    wheelResultEl.hidden = false;
    Sound.ding();
    Confetti.fromEl(wheelResultEl, 80);

    wheelHistory.unshift(winner);
    wheelHistory = wheelHistory.slice(0, 12);
    renderHistory(wheelHistoryListEl, wheelHistory, wheelHistoryEl);

    if (removeWinnerEl.checked) {
      state.wheel.items = items.filter((x) => x !== winner);
      renderWheelList();
      drawWheel();
      if (!state.wheel.items.length) {
        wheelResultEl.hidden = true;
        wheelHintEl.textContent = 'Все участники выбраны. Добавьте новых, чтобы продолжить';
        return;
      }
    }
    setHint();
    save();
  }

  function renderWheelList() {
    wheelCountEl.textContent = String(state.wheel.items.length);
    wheelListEl.innerHTML = '';
    if (!state.wheel.items.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Пока никого. Впишите имя и нажмите «+» — можно добавлять по одному.';
      wheelListEl.appendChild(li);
    } else {
      state.wheel.items.forEach((label, i) => {
        wheelListEl.appendChild(makeChip(label, sectorColor(i), () => {
          state.wheel.items.splice(i, 1);
          renderWheelList();
          drawWheel();
          setHint();
          save();
        }));
      });
    }
    setHint();
  }

  function addWheelItems(raw) {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    let added = 0;
    parts.forEach((p) => {
      if (state.wheel.items.length >= 60) return;
      state.wheel.items.push(p.slice(0, 48));
      added++;
    });
    if (added) {
      Sound.thump();
      renderWheelList();
      drawWheel();
      save();
    }
    return added;
  }

  $('#wheelForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#wheelInput');
    if (!input.value.trim()) return;
    addWheelItems(input.value);
    input.value = '';
    input.focus();
  });

  spinBtn.addEventListener('click', spin);

  $('#wheelShuffle').addEventListener('click', () => {
    if (state.wheel.items.length < 2) return;
    state.wheel.items = shuffle(state.wheel.items);
    renderWheelList();
    drawWheel();
    save();
  });

  $('#wheelClear').addEventListener('click', () => {
    if (!state.wheel.items.length) return;
    state.wheel.items = [];
    wheelResultEl.hidden = true;
    renderWheelList();
    drawWheel();
    save();
  });

  $('#wheelDemo').addEventListener('click', () => {
    state.wheel.items = ['Аня', 'Марк', 'Лиза', 'Тимур', 'Соня', 'Кирилл'];
    wheelResultEl.hidden = true;
    renderWheelList();
    drawWheel();
    save();
  });

  removeWinnerEl.addEventListener('change', () => {
    state.wheel.removeWinner = removeWinnerEl.checked;
    save();
  });

  /* ══════════════ РАНДОМАЙЗЕР ══════════════ */

  const pickListEl = $('#pickList');
  const pickCountEl = $('#pickCount');
  const pickValueEl = $('#pickValue');
  const pickBtn = $('#pickBtn');
  const pickHistoryEl = $('#pickHistory');
  const pickHistoryListEl = $('#pickHistoryList');
  const noRepeatEl = $('#pickNoRepeat');

  let picking = false;
  let pickHistory = [];
  let usedPool = [];

  function renderPickList() {
    pickCountEl.textContent = String(state.picker.items.length);
    pickListEl.innerHTML = '';
    if (!state.picker.items.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Пусто. Добавьте варианты — например «пицца», «суши», «паста».';
      pickListEl.appendChild(li);
    } else {
      state.picker.items.forEach((label, i) => {
        pickListEl.appendChild(makeChip(label, null, () => {
          state.picker.items.splice(i, 1);
          usedPool = usedPool.filter((x) => state.picker.items.includes(x));
          renderPickList();
          save();
        }));
      });
    }
  }

  function addPickItems(raw) {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    let added = 0;
    parts.forEach((p) => {
      if (state.picker.items.length >= 60) return;
      state.picker.items.push(p.slice(0, 64));
      added++;
    });
    if (added) {
      Sound.thump();
      renderPickList();
      save();
    }
    return added;
  }

  $('#pickForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#pickInput');
    if (!input.value.trim()) return;
    addPickItems(input.value);
    input.value = '';
    input.focus();
  });

  function pick() {
    if (picking) return;
    const all = state.picker.items;
    if (!all.length) return;

    Sound.ensure();
    let pool = all;
    if (noRepeatEl.checked) {
      pool = all.filter((x) => !usedPool.includes(x));
      if (!pool.length) { usedPool = []; pool = all; }
    }

    const winner = pickRandom(pool);
    picking = true;
    pickBtn.disabled = true;
    pickValueEl.classList.remove('is-done');
    pickValueEl.classList.add('is-rolling');

    const ticks = reduceMotion ? 4 : 16;
    let i = 0;

    (function roll() {
      pickValueEl.textContent = pickRandom(all);
      if (Sound.on && i % 2 === 0) Sound.tick(1 - i / ticks);
      i++;
      if (i < ticks) {
        setTimeout(roll, 40 + Math.pow(i / ticks, 2) * 130);
      } else {
        pickValueEl.textContent = winner;
        pickValueEl.classList.remove('is-rolling');
        pickValueEl.classList.add('is-done');
        picking = false;
        pickBtn.disabled = false;
        Sound.ding();
        Confetti.fromEl(pickValueEl, 70);

        if (noRepeatEl.checked) usedPool.push(winner);
        pickHistory.unshift(winner);
        pickHistory = pickHistory.slice(0, 12);
        renderHistory(pickHistoryListEl, pickHistory, pickHistoryEl);
      }
    })();
  }

  pickBtn.addEventListener('click', pick);

  $('#pickShuffle').addEventListener('click', () => {
    if (state.picker.items.length < 2) return;
    state.picker.items = shuffle(state.picker.items);
    renderPickList();
    save();
  });

  $('#pickClear').addEventListener('click', () => {
    if (!state.picker.items.length) return;
    state.picker.items = [];
    usedPool = [];
    pickValueEl.textContent = '—';
    pickValueEl.classList.remove('is-done');
    renderPickList();
    save();
  });

  $('#pickDemo').addEventListener('click', () => {
    state.picker.items = ['Пицца', 'Суши', 'Паста', 'Бургеры', 'Шаурма', 'Домашний суп'];
    pickValueEl.textContent = '—';
    usedPool = [];
    renderPickList();
    save();
  });

  noRepeatEl.addEventListener('change', () => {
    state.picker.noRepeat = noRepeatEl.checked;
    usedPool = [];
    save();
  });

  /* ══════════════ КУБИКИ ══════════════ */

  const PIPS = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };

  const diceRow = $('#diceRow');
  const diceTotalEl = $('#diceTotal');
  const diceFormulaEl = $('#diceFormula');
  const diceCountEl = $('#diceCount');
  const rollBtn = $('#rollDice');
  const diceStats = { rolls: 0, min: null, max: null, sum: 0 };
  let diceHistory = [];
  let rolling = false;

  function resetTotal() {
    diceTotalEl.textContent = '—';
    diceTotalEl.parentElement.classList.add('is-empty');
  }

  function paintDie(die, value, sides) {
    die.innerHTML = '';
    die.classList.toggle('big', sides >= 100);
    if (sides === 6 && PIPS[value]) {
      const pips = document.createElement('div');
      pips.className = 'pips';
      for (let i = 0; i < 9; i++) {
        const cell = document.createElement('span');
        if (PIPS[value].includes(i)) cell.className = 'pip';
        pips.appendChild(cell);
      }
      die.appendChild(pips);
    } else {
      die.textContent = String(value);
    }
  }

  function makeDie(value, sides) {
    const die = document.createElement('div');
    die.className = 'die';
    paintDie(die, value, sides);
    return die;
  }

  function renderDice(values) {
    diceRow.innerHTML = '';
    const sides = state.dice.sides;
    const list = values && values.length ? values : new Array(state.dice.count).fill(0);
    list.forEach((v) => {
      diceRow.appendChild(makeDie(v || 1, sides));
    });
  }

  function updateDiceMeta() {
    diceCountEl.textContent = String(state.dice.count);
    diceFormulaEl.textContent = 'd' + state.dice.sides + ' × ' + state.dice.count;
    $$('#diceFaces .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.sides) === state.dice.sides);
    });
    diceStatsEls();
  }

  function diceStatsEls() {
    $('#diceRolls').textContent = String(diceStats.rolls);
    $('#diceMin').textContent = diceStats.min === null ? '—' : String(diceStats.min);
    $('#diceMax').textContent = diceStats.max === null ? '—' : String(diceStats.max);
    $('#diceAvg').textContent = diceStats.rolls
      ? (diceStats.sum / diceStats.rolls).toFixed(1).replace('.', ',')
      : '—';
  }

  function rollDice() {
    if (rolling) return;
    rolling = true;
    rollBtn.disabled = true;
    Sound.ensure();

    const sides = state.dice.sides;
    const count = state.dice.count;
    const spinMs = reduceMotion ? 240 : 760;
    const t0 = performance.now();
    let lastSound = 0;
    diceTotalEl.parentElement.classList.add('is-empty');

    diceRow.innerHTML = '';
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const die = makeDie(1 + randInt(sides), sides);
      die.classList.add('is-rolling');
      die.style.animationDelay = i * 40 + 'ms';
      diceRow.appendChild(die);
      nodes.push(die);
    }

    (function tick(now) {
      const t = Math.min(1, (now - t0) / spinMs);
      nodes.forEach((die) => paintDie(die, 1 + randInt(sides), sides));

      if (now - lastSound > 110) { if (Sound.on) Sound.tick(0.75); lastSound = now; }

      if (t < 1) {
        requestAnimationFrame(tick);
        return;
      }

      const values = [];
      for (let i = 0; i < count; i++) values.push(1 + randInt(sides));

      nodes.forEach((die, i) => {
        paintDie(die, values[i], sides);
        die.classList.remove('is-rolling');
        die.classList.add('landed');
        die.style.animationDelay = i * 55 + 'ms';
      });

      const total = values.reduce((a, b) => a + b, 0);
      diceTotalEl.textContent = String(total);
      diceTotalEl.parentElement.classList.remove('is-empty');
      Sound.ding();

      diceStats.rolls++;
      diceStats.sum += total;
      diceStats.min = diceStats.min === null ? total : Math.min(diceStats.min, total);
      diceStats.max = diceStats.max === null ? total : Math.max(diceStats.max, total);
      diceStatsEls();

      diceHistory.unshift('d' + sides + ': ' + values.join(' + ') + ' = ' + total);
      diceHistory = diceHistory.slice(0, 10);
      renderHistory($('#diceHistoryList'), diceHistory, $('#diceHistory'));

      rolling = false;
      rollBtn.disabled = false;
    })(performance.now());
  }

  $$('#diceFaces .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.dice.sides = Number(b.dataset.sides);
      resetTotal();
      renderDice();
      updateDiceMeta();
      Sound.tick(1);
      save();
    });
  });

  $('#dicePlus').addEventListener('click', () => {
    state.dice.count = Math.min(8, state.dice.count + 1);
    resetTotal();
    renderDice();
    updateDiceMeta();
    Sound.tick(1);
    save();
  });

  $('#diceMinus').addEventListener('click', () => {
    state.dice.count = Math.max(1, state.dice.count - 1);
    resetTotal();
    renderDice();
    updateDiceMeta();
    Sound.tick(1);
    save();
  });

  rollBtn.addEventListener('click', rollDice);

  /* ══════════════ общее ══════════════ */

  function makeChip(label, color, onDelete) {
    const li = document.createElement('li');
    li.className = 'chip';
    if (color) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = color;
      li.appendChild(dot);
    }
    const span = document.createElement('span');
    span.className = 'label';
    span.textContent = label;
    li.appendChild(span);

    const btn = document.createElement('button');
    btn.className = 'del';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Удалить ' + label);
    btn.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    btn.addEventListener('click', onDelete);
    li.appendChild(btn);
    return li;
  }

  function renderHistory(listEl, items, wrapEl) {
    listEl.innerHTML = '';
    items.forEach((item, i) => {
      const li = document.createElement('li');
      const idx = document.createElement('span');
      idx.className = 'idx';
      idx.textContent = String(i + 1);
      const txt = document.createElement('span');
      txt.className = 'txt';
      txt.textContent = item;
      li.appendChild(idx);
      li.appendChild(txt);
      listEl.appendChild(li);
    });
    wrapEl.hidden = !items.length;
  }

  /* ───────────── горячие клавиши ───────────── */

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea';
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (state.mode === 'wheel') spin();
      else if (state.mode === 'picker') pick();
      else rollDice();
      return;
    }
    if (!typing && e.key === ' ' && state.mode === 'wheel' && e.target === document.body) {
      e.preventDefault();
      spin();
    }
  });

  /* ───────────── старт ───────────── */

  function init() {
    removeWinnerEl.checked = state.wheel.removeWinner !== false;
    noRepeatEl.checked = state.picker.noRepeat === true;

    renderWheelList();
    renderPickList();
    renderDice();
    updateDiceMeta();
    resetTotal();

    const fromHash = (location.hash || '').replace('#', '');
    const start = ['wheel', 'picker', 'dice'].indexOf(fromHash) >= 0
      ? fromHash
      : (state.mode || 'wheel');
    setMode(start);
    resizeWheel();
    drawWheel();

    window.addEventListener('resize', () => {
      resizeWheel();
      drawWheel();
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { resizeWheel(); drawWheel(); });
    }
  }

  init();
})();
