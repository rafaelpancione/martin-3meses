(() => {
  'use strict';

  const ASSET_VERSION = '3';
  const C = window.CONVITE || {};
  const IMG = C.imagens || {};
  const DEFAULT_POSE = 'assets/img/grinch-maroto.webp';
  const PHOTO = IMG.foto || 'assets/img/martin-1.jpg';
  const PHOTO_PLACEHOLDER = IMG.fotoPlaceholder || 'assets/img/martin-placeholder.svg';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const params = new URLSearchParams(location.search);
  const forcedScene = params.has('cena') ? Math.min(4, Math.max(0, parseInt(params.get('cena'), 10) || 0)) : null;
  const audioDisabled = params.get('mudo') === '1';
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const LINES = {
    abertura: { text: 'Ora, ora, ora... Mas o que temos aqui? Um convite? Humpf! Quem foi que teve a brilhante ideia de fazer uma festa?', dur: 9.01 },
    roubar: { text: 'Uma festa para o Martin?! Três meses?! Três meses de fofura, sorrisos e todo mundo babando por esse bebê? Que coisa mais... irritantemente adorável! Eu devia roubar essa festa!', dur: 14.99 },
    coracao: { text: 'Mas... mas... O QUÊ?! Olhem só essa carinha! Esse sorriso! Ah, não... Estou sentindo uma coisa estranha... Meu coração está crescendo! Três tamanhos! Um para cada mês desse pestinha!', dur: 15.07 },
    convite: { text: 'Argh! Está bem! Eu desisto! Não vou roubar a festa... Vou deixar vocês participarem também! Então anotem aí, seus sortudos!', dur: 9.82 },
    data: { text: 'Sábado, dia 19 de dezembro, a partir das 13 horas! Vamos comemorar os três meses do Martin!', dur: 8.12 },
    final: { text: 'E tratem de aparecer! Não é todo dia que o Grinch faz um convite desses. Hahaha! Ho, ho... Humpf!', dur: 8.07 },
    docinhos: { text: 'Apareça! Senão eu roubo todos os docinhos! Rá, rá, rá, rá!', dur: 4.91 },
    cutuca: { text: 'Ei! Para de me cutucar!', dur: 2.17 },
    fofo: { text: 'Eu não sou fofo. Fofo é o Martin!', dur: 2.85 },
    presente: { text: 'Presente? Pode deixar comigo! Eu guardo direitinho. Rá, rá, rá!', dur: 5.49 }
  };
  const CARD_LINES = ['convite', 'data', 'final'];
  const CARD_GAP = 500;
  const POKES = ['docinhos', 'cutuca', 'fofo', 'presente'];
  const LOOP_TRAVESSA = 38.4;
  const LOOP_FELIZ = 30.4762;
  const LOOP_END = { 'musica-travessa': LOOP_TRAVESSA, 'musica-feliz': LOOP_FELIZ };
  const MUSIC_VOLUME = 0.32;
  const DUCK_RATIO = 0.10 / MUSIC_VOLUME;
  const CROSSFADE = 1.5;
  const HEART_TIMES = [9.7, 10.6, 11.6];
  const HEART_RATES = [1.0, 1.2, 1.45];
  const SOUNDS = [
    'fala-abertura', 'fala-roubar', 'fala-coracao', 'fala-convite', 'fala-data', 'fala-final',
    'fala-docinhos', 'fala-cutuca', 'fala-fofo', 'fala-presente',
    'musica-travessa', 'musica-feliz',
    'sfx-abre', 'sfx-pop', 'sfx-whoosh', 'sfx-cresce', 'sfx-brilho'
  ];

  function versioned(src) {
    const url = String(src || '').trim();
    if (!url || /^(data|blob):/i.test(url)) return url;
    return `${url}${url.includes('?') ? '&' : '?'}v=${ASSET_VERSION}`;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const audio = (() => {
    const raw = {};
    const decoded = {};
    let ctx = null;
    let master = null;
    let duck = null;
    let muted = false;
    let wantedMusic = null;
    let music = null;
    let voice = null;
    let suspendedByPage = false;

    function preload() {
      if (audioDisabled || !window.fetch) return;
      SOUNDS.forEach((name) => {
        raw[name] = fetch(versioned(`assets/audio/${name}.mp3`))
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null);
      });
    }

    function decode(name) {
      if (!ctx) return Promise.resolve(null);
      if (!decoded[name]) {
        decoded[name] = (raw[name] || Promise.resolve(null))
          .then((data) => (data ? new Promise((resolve) => {
            try {
              const p = ctx.decodeAudioData(data, resolve, () => resolve(null));
              if (p && p.catch) p.catch(() => resolve(null));
            } catch (e) {
              resolve(null);
            }
          }) : null))
          .catch(() => null);
      }
      return decoded[name];
    }

    function ready(name, timeoutMs) {
      if (!ctx) return Promise.resolve(null);
      return Promise.race([decode(name), sleep(timeoutMs).then(() => null)]);
    }

    function unlock() {
      if (audioDisabled) return;
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch (e) { /* unsupported */ }
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(ctx.destination);
          duck = ctx.createGain();
          duck.gain.value = 1;
          duck.connect(master);
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
        } catch (e) {
          ctx = null;
          return;
        }
        SOUNDS.forEach(decode);
        if (wantedMusic) playMusic(wantedMusic);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    }

    function sfx(name, rate = 1, gain = 0.9) {
      if (!ctx) return;
      decode(name).then((buf) => {
        if (!buf || !ctx) return;
        try {
          const src = ctx.createBufferSource();
          const g = ctx.createGain();
          src.buffer = buf;
          src.playbackRate.value = rate;
          g.gain.value = gain;
          src.connect(g).connect(master);
          src.start();
        } catch (e) { /* ignore */ }
      });
    }

    function ramp(param, value, seconds) {
      const t = ctx.currentTime;
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(value, t + seconds);
    }

    function playMusic(name) {
      wantedMusic = name;
      if (!ctx) return;
      if (music && music.name === name) return;
      decode(name).then((buf) => {
        if (!buf || !ctx || wantedMusic !== name || (music && music.name === name)) return;
        try {
          const src = ctx.createBufferSource();
          const g = ctx.createGain();
          src.buffer = buf;
          src.loop = true;
          src.loopStart = 0;
          src.loopEnd = Math.min(buf.duration, LOOP_END[name] || buf.duration);
          g.gain.value = 0;
          src.connect(g).connect(duck);
          src.start();
          ramp(g.gain, MUSIC_VOLUME, music ? CROSSFADE : 0.8);
          if (music) {
            const old = music;
            ramp(old.gain.gain, 0, CROSSFADE);
            setTimeout(() => { try { old.src.stop(); } catch (e) { /* already stopped */ } }, CROSSFADE * 1000 + 150);
          }
          music = { name, src, gain: g };
        } catch (e) { /* ignore */ }
      });
    }

    function stopVoice() {
      if (voice) {
        const v = voice;
        voice = null;
        try { v.stop(); } catch (e) { /* already stopped */ }
      }
      if (ctx && duck) ramp(duck.gain, 1, 0.6);
    }

    function playVoice(buf) {
      if (!ctx || !buf) return;
      stopVoice();
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.onended = () => {
          if (voice === src) {
            voice = null;
            ramp(duck.gain, 1, 0.6);
          }
        };
        ramp(duck.gain, DUCK_RATIO, 0.25);
        src.start();
        voice = src;
      } catch (e) { /* ignore */ }
    }

    function setMuted(value) {
      muted = value;
      if (ctx && master) ramp(master.gain, muted ? 0 : 1, 0.15);
    }

    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') {
          suspendedByPage = true;
          ctx.suspend().catch(() => {});
        }
      } else if (suspendedByPage) {
        suspendedByPage = false;
        ctx.resume().catch(() => {});
      }
    });

    return {
      preload, unlock, ready, sfx, playMusic, playVoice, stopVoice, setMuted,
      get muted() { return muted; },
      get enabled() { return !!ctx; }
    };
  })();

  const fx = (() => {
    const canvas = $('#fx');
    const c2d = canvas.getContext('2d');
    const COLORS = ['#C8102E', '#E9B949', '#8CC63F', '#FF4D6D', '#FFF6E3', '#7FD1FF'];
    const MAX = 90;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let flakes = [];
    let confetti = [];
    let raf = 0;
    let last = 0;
    let trickle = false;
    let trickleAt = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function makeFlake(front, anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -10,
        r: front ? 2.2 + Math.random() * 1.8 : 0.8 + Math.random() * 1.4,
        vy: front ? 34 + Math.random() * 26 : 12 + Math.random() * 16,
        a: front ? 0.85 : 0.5,
        phase: Math.random() * Math.PI * 2,
        sway: front ? 18 : 8,
        front
      };
    }

    function seed() {
      const total = reduceMotion ? 24 : 56;
      const front = reduceMotion ? 6 : 18;
      flakes = [];
      for (let i = 0; i < total; i++) flakes.push(makeFlake(i < front, true));
    }

    function makeConfetto(x, y, burst) {
      const angle = burst ? (-Math.PI / 2) + (Math.random() - 0.5) * 1.9 : Math.PI / 2;
      const speed = burst ? 260 + Math.random() * 260 : 30 + Math.random() * 30;
      return {
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 5,
        h: 9 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 10,
        color: COLORS[(Math.random() * COLORS.length) | 0],
        phase: Math.random() * Math.PI * 2
      };
    }

    function burst(x, y, count = 34) {
      if (reduceMotion) return;
      const room = Math.max(0, MAX - flakes.length - confetti.length);
      for (let i = 0; i < Math.min(count, room); i++) confetti.push(makeConfetto(x, y, true));
    }

    function step(t) {
      raf = requestAnimationFrame(step);
      const dt = Math.min(0.05, (t - (last || t)) / 1000);
      last = t;
      c2d.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.phase += dt * 1.3;
        f.y += f.vy * dt;
        const x = f.x + Math.sin(f.phase) * f.sway;
        if (f.y > h + 10) Object.assign(f, makeFlake(f.front, false));
        c2d.globalAlpha = f.a;
        c2d.fillStyle = '#FFFFFF';
        c2d.beginPath();
        c2d.arc(x, f.y, f.r, 0, Math.PI * 2);
        c2d.fill();
      }
      if (trickle && t - trickleAt > 900 && confetti.length < 10 && !reduceMotion) {
        trickleAt = t;
        confetti.push(makeConfetto(Math.random() * w, -12, false));
      }
      confetti = confetti.filter((p) => p.y < h + 20);
      for (const p of confetti) {
        p.vy += 420 * dt;
        p.vx *= 0.985;
        p.vy = Math.min(p.vy, 140);
        p.phase += dt * 4;
        p.x += (p.vx + Math.sin(p.phase) * 30) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        c2d.globalAlpha = 1;
        c2d.save();
        c2d.translate(p.x, p.y);
        c2d.rotate(p.rot);
        c2d.scale(1, Math.cos(p.phase));
        c2d.fillStyle = p.color;
        c2d.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        c2d.restore();
      }
      c2d.globalAlpha = 1;
    }

    function start() {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(step);
      }
    }

    function stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function init() {
      resize();
      seed();
      start();
      window.addEventListener('resize', () => { resize(); });
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    }

    return {
      init, burst,
      setTrickle(on) { trickle = on; },
      clear() { confetti = []; }
    };
  })();

  const stage = $('#stage');
  const world = $('#world');
  const envelope = $('#envelope');
  const actorBody = $('#actorBody');
  const heartBadge = $('#badge');
  const bubble = $('#bubble');
  const bubbleTyped = $('.typed', bubble);
  const bubbleRest = $('.rest', bubble);
  const soundBtn = $('#soundBtn');
  const finalEl = $('#final');
  const buddy = $('#buddy');
  const pokeBubble = $('#pokeBubble');
  const speechZone = $('#speechZone');
  const speechInner = $('.speech-inner', speechZone);
  const photoRow = $('.photo-row');
  const buddyWrap = $('.buddy-wrap');
  const buddyBody = $('.buddy-body', buddy);

  const state = { scene: 0, token: 0, seq: 0, timers: [], opening: false, typing: 0, pokeIndex: 0, pokeTimer: 0 };

  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    state.timers.push(id);
    return id;
  }

  function clearTimers() {
    state.timers.forEach(clearTimeout);
    state.timers = [];
    cancelAnimationFrame(state.typing);
  }

  function retrigger(el, cls, ms) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    if (ms) setTimeout(() => el.classList.remove(cls), ms);
  }

  function hideBubble() {
    bubble.classList.remove('show', 'done');
  }

  function measureBubble() {
    stage.style.setProperty('--bb', `${Math.round(bubble.offsetTop + bubble.offsetHeight + 28)}px`);
  }

  function prepareBubble(text) {
    cancelAnimationFrame(state.typing);
    bubbleTyped.textContent = '';
    bubbleRest.textContent = text;
    measureBubble();
  }

  function showBubble(text, durationSec, instant) {
    cancelAnimationFrame(state.typing);
    bubble.setAttribute('aria-label', text);
    bubble.classList.remove('done');
    bubble.classList.add('show');
    if (instant || reduceMotion) {
      bubbleTyped.textContent = text;
      bubbleRest.textContent = '';
      if (instant) bubble.classList.add('done');
      return;
    }
    bubbleTyped.textContent = '';
    bubbleRest.textContent = text;
    const total = Math.max(0.6, durationSec * 0.92) * 1000;
    const t0 = performance.now();
    const tick = (now) => {
      const n = Math.min(text.length, Math.ceil(((now - t0) / total) * text.length));
      bubbleTyped.textContent = text.slice(0, n);
      bubbleRest.textContent = text.slice(n);
      if (n < text.length) state.typing = requestAnimationFrame(tick);
    };
    state.typing = requestAnimationFrame(tick);
  }

  async function speak(key, token, withBubble = true) {
    const line = LINES[key];
    const buf = await audio.ready(`fala-${key}`, 2500);
    if (token !== state.token) return 0;
    const duration = buf ? buf.duration : line.dur;
    if (buf) audio.playVoice(buf);
    if (withBubble) {
      showBubble(line.text, duration, false);
      later(() => bubble.classList.add('done'), duration * 1000 + 150);
    }
    return duration;
  }

  function setHeart(step) {
    stage.dataset.heart = String(step);
    heartBadge.textContent = step === 1 ? '1 mês' : step === 2 ? '2 meses' : step >= 3 ? `${C.meses || 3} meses!` : '';
    if (step > 0) retrigger(heartBadge, 'pop', 500);
  }

  // Card speech zone: an in-flow slot between the "3 meses" seal and the photo row.
  // It stays open across consecutive lines (only its height follows the text) and closes on hideCardBubble().
  function fitSpeechZone() {
    if (!speechZone.classList.contains('open')) return;
    const buddyCenter = photoRow.offsetLeft + buddyWrap.offsetLeft + buddyWrap.offsetWidth / 2;
    const bubbleLeft = speechZone.offsetLeft + pokeBubble.offsetLeft;
    const tail = Math.min(pokeBubble.offsetWidth - 26, Math.max(26, buddyCenter - bubbleLeft));
    pokeBubble.style.setProperty('--tail-x', `${Math.round(tail)}px`);
    speechZone.style.height = `${speechInner.offsetHeight}px`;
  }

  function showCardBubble(text) {
    pokeBubble.textContent = text;
    speechZone.classList.add('open');
    pokeBubble.classList.add('show');
    fitSpeechZone();
  }

  function hideCardBubble() {
    pokeBubble.classList.remove('show');
    speechZone.classList.remove('open');
    speechZone.style.height = '0px';
  }

  // A poke can happen with the card scrolled past the speech zone: bring the zone back into view,
  // below the floating top bar (sound button ends at ~54px).
  function revealSpeechZone() {
    setTimeout(() => {
      if (!speechZone.classList.contains('open')) return;
      const top = speechZone.getBoundingClientRect().top - finalEl.getBoundingClientRect().top;
      if (top < 62) finalEl.scrollTo({ top: Math.max(0, finalEl.scrollTop + top - 66), behavior: reduceMotion ? 'auto' : 'smooth' });
    }, reduceMotion ? 0 : 380);
  }

  function sayInCard(key, seq) {
    const line = LINES[key];
    return audio.ready(`fala-${key}`, 1500).then((buf) => {
      if (seq !== state.seq) return 0;
      if (buf) audio.playVoice(buf);
      showCardBubble(line.text);
      return buf ? buf.duration : line.dur;
    });
  }

  async function cardSequence(seq) {
    clearTimeout(state.pokeTimer);
    for (const key of CARD_LINES) {
      if (seq !== state.seq) return;
      if (key !== 'convite') buddy.classList.add('happy');
      const duration = await sayInCard(key, seq);
      if (seq !== state.seq) return;
      await sleep(duration * 1000 + CARD_GAP);
    }
    if (seq === state.seq) hideCardBubble();
  }

  function heartOrigin() {
    const heart = $('#heart').getBoundingClientRect();
    const box = stage.getBoundingClientRect();
    return { x: heart.left - box.left + heart.width / 2, y: heart.top - box.top + heart.height / 2 };
  }

  const scenes = {
    0() {},
    1(token, instant) {
      audio.playMusic('musica-travessa');
      if (instant) {
        showBubble(LINES.abertura.text, 0, true);
        return;
      }
      audio.sfx('sfx-whoosh');
      later(() => speak('abertura', token), 650);
    },
    2(token, instant) {
      audio.playMusic('musica-travessa');
      if (instant) {
        showBubble(LINES.roubar.text, 0, true);
        return;
      }
      audio.sfx('sfx-whoosh', 1.15);
      envelope.classList.add('tremble');
      setTimeout(() => envelope.classList.remove('tremble'), 450);
      retrigger(actorBody, 'snatch', 650);
      if (!reduceMotion) retrigger(world, 'shake', 550);
      later(() => speak('roubar', token), 450);
    },
    3(token, instant) {
      if (instant) {
        audio.playMusic('musica-feliz');
        setHeart(3);
        showBubble(LINES.coracao.text, 0, true);
        return;
      }
      setHeart(0);
      audio.sfx('sfx-brilho');
      later(async () => {
        await speak('coracao', token);
        if (token !== state.token) return;
        const spokeAt = performance.now();
        HEART_TIMES.forEach((at, i) => {
          later(() => {
            setHeart(i + 1);
            audio.sfx('sfx-cresce', HEART_RATES[i], 1);
            if (i === 0) {
              audio.playMusic('musica-feliz');
              const o = heartOrigin();
              fx.burst(o.x, o.y, 34);
            }
          }, Math.max(0, at * 1000 - (performance.now() - spokeAt)));
        });
      }, 700);
    },
    4(token, instant) {
      audio.playMusic('musica-feliz');
      hideBubble();
      updateCountdown();
      fx.setTrickle(true);
      finalEl.scrollTop = 0;
      stage.classList.remove('scrolled');
      if (!instant) audio.sfx('sfx-pop');
      const seq = state.seq;
      later(() => cardSequence(seq), instant ? 300 : 700);
    }
  };

  function goTo(n, instant = false) {
    clearTimers();
    audio.stopVoice();
    state.token += 1;
    state.seq += 1;
    state.scene = n;
    clearTimeout(state.pokeTimer);
    hideCardBubble();
    buddy.classList.remove('happy');
    stage.classList.remove('opening');
    stage.dataset.scene = String(n);
    if (n !== 3) setHeart(0);
    if (n !== 4) {
      fx.setTrickle(false);
      stage.classList.remove('scrolled');
      finalEl.scrollTop = 0;
    }
    if (n === 0 || n === 4) {
      hideBubble();
    } else {
      bubble.classList.remove('done');
      if (!instant) bubble.classList.remove('show');
      prepareBubble(LINES[['', 'abertura', 'roubar', 'coracao'][n]].text);
    }
    scenes[n](state.token, instant);
  }

  function next() {
    if (state.scene >= 1 && state.scene <= 3) goTo(state.scene + 1);
  }

  function openInvite() {
    if (state.opening || state.scene !== 0) return;
    state.opening = true;
    audio.unlock();
    audio.sfx('sfx-abre');
    audio.playMusic('musica-travessa');
    stage.classList.add('opening');
    later(() => {
      const r = envelope.getBoundingClientRect();
      const box = stage.getBoundingClientRect();
      fx.burst(r.left - box.left + r.width / 2, r.top - box.top + r.height * 0.3, 26);
    }, 450);
    later(() => {
      state.opening = false;
      goTo(1);
    }, 1350);
  }

  function updateCountdown() {
    const el = $('#countdown');
    const eventDay = String(C.inicio || '2026-12-19').slice(0, 10).split('-').map(Number);
    let today;
    try {
      today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(new Date()).split('-').map(Number);
    } catch (e) {
      const d = new Date();
      today = [d.getFullYear(), d.getMonth() + 1, d.getDate()];
    }
    const days = Math.round((Date.UTC(eventDay[0], eventDay[1] - 1, eventDay[2]) - Date.UTC(today[0], today[1] - 1, today[2])) / 864e5);
    el.textContent = '';
    if (days > 1) {
      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = String(days);
      el.append('Faltam ', num, ' dias');
    } else {
      el.textContent = days === 1 ? 'É amanhã!' : days === 0 ? 'É hoje! 🎉' : 'Foi um dia lindo 💚';
    }
  }

  function toUtcStamp(iso) {
    return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function placeText() {
    const local = C.local || {};
    return [local.nome, local.endereco].filter(Boolean).join(' — ');
  }

  function tidyAddress(text) {
    return String(text).replace(/,\s+(\d)/g, ',\u00A0$1').replace(/\s+[–-]\s+(\S+)$/, '\u00A0–\u00A0$1');
  }

  function isIOS() {
    const ua = navigator.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function fillCard() {
    const title = C.titulo || 'Mêsversário do Martin';
    const titleEl = $('#cardTitle');
    titleEl.textContent = '';
    title.split(/\s+/).forEach((word, i, all) => {
      const span = document.createElement('span');
      span.textContent = word;
      titleEl.appendChild(span);
      if (i < all.length - 1) titleEl.appendChild(document.createTextNode(' '));
    });
    const months = C.meses || 3;
    $('#coverSub').textContent = `${title} · ${months} ${months === 1 ? 'mês' : 'meses'}`;
    $('#sealNum').textContent = String(months);
    $('#sealWord').textContent = months === 1 ? 'mês' : 'meses';
    if (C.dataTexto) $('#infoDate').textContent = C.dataTexto;
    if (C.horaTexto) $('#infoTime').textContent = C.horaTexto;
    if (C.assinatura) $('#signature').textContent = C.assinatura;

    const local = C.local || {};
    const placeEl = $('#infoPlace');
    placeEl.textContent = '';
    const placeRow = $('#placeRow');
    const placeLabel = $('.info-label', placeRow);
    if (local.nome || local.endereco) {
      placeEl.classList.remove('pending');
      placeRow.classList.add('place');
      placeLabel.hidden = false;
      const main = local.nome || String(local.endereco).split(' — ')[0];
      const rest = local.nome ? local.endereco : String(local.endereco).split(' — ').slice(1).join(' — ');
      placeEl.appendChild(document.createTextNode(tidyAddress(main)));
      if (rest) {
        const small = document.createElement('small');
        small.textContent = tidyAddress(rest);
        placeEl.appendChild(small);
      }
    } else {
      placeRow.classList.remove('place');
      placeLabel.hidden = true;
      placeEl.classList.add('pending');
      placeEl.textContent = 'Local: avisaremos em breve';
    }

    const mapBtn = $('#mapBtn');
    if (local.mapaUrl) {
      mapBtn.href = local.mapaUrl;
      mapBtn.hidden = false;
    } else {
      mapBtn.hidden = true;
    }

    const calBtn = $('#calBtn');
    if (isIOS()) {
      calBtn.href = 'assets/martin-3meses.ics';
      calBtn.removeAttribute('target');
    } else {
      const start = C.inicio || '2026-12-19T13:00:00-03:00';
      const end = C.fim || '2026-12-19T17:00:00-03:00';
      const details = `${title} · ${months} meses 🎄\nConvite: ${C.urlConvite || location.href.split('?')[0]}`;
      calBtn.href = 'https://calendar.google.com/calendar/render?action=TEMPLATE'
        + `&text=${encodeURIComponent(`${title} · ${months} meses`)}`
        + `&dates=${toUtcStamp(start)}/${toUtcStamp(end)}`
        + `&details=${encodeURIComponent(details)}`
        + `&location=${encodeURIComponent(placeText())}`
        + '&ctz=America/Sao_Paulo';
    }
  }

  function imageFor(key) {
    const own = String(IMG[key] || '').trim();
    const maroto = String(IMG.maroto || '').trim() || DEFAULT_POSE;
    if (key === 'marotoPiscando') return own;
    if (key === 'felizPiscando') return String(IMG.feliz || '').trim() ? own : String(IMG.marotoPiscando || '').trim();
    return own || maroto;
  }

  function setupImages() {
    const fallback = versioned(imageFor('maroto'));
    const sources = new Set();
    $$('img[data-img]').forEach((img) => {
      const isBlink = img.classList.contains('blink-img');
      const src = versioned(imageFor(img.dataset.img));
      if (!src) {
        img.hidden = true;
        return;
      }
      img.addEventListener('error', function onError() {
        img.removeEventListener('error', onError);
        if (isBlink) img.hidden = true;
        else if (img.getAttribute('src') !== fallback) img.src = fallback;
      });
      img.src = src;
      sources.add(src);
    });
    sources.forEach((src) => { new Image().src = src; });
    $$('img.photo').forEach((img) => {
      img.addEventListener('error', function onError() {
        img.removeEventListener('error', onError);
        img.src = versioned(PHOTO_PLACEHOLDER);
      });
      img.src = versioned(PHOTO);
    });
  }

  function startBlinking(el) {
    if (reduceMotion) return;
    const blink = () => {
      el.classList.add('blink');
      setTimeout(() => {
        el.classList.remove('blink');
        setTimeout(blink, 3000 + Math.random() * 2000);
      }, 130);
    };
    setTimeout(blink, 2000 + Math.random() * 2500);
  }

  function poke() {
    const key = POKES[state.pokeIndex % POKES.length];
    state.pokeIndex += 1;
    audio.unlock();
    retrigger(buddy, 'poked', 550);
    state.seq += 1;
    const seq = state.seq;
    clearTimeout(state.pokeTimer);
    audio.stopVoice();
    showCardBubble(LINES[key].text);
    revealSpeechZone();
    sayInCard(key, seq).then((duration) => {
      if (seq !== state.seq) return;
      clearTimeout(state.pokeTimer);
      state.pokeTimer = setTimeout(hideCardBubble, duration * 1000 + 1200);
    });
  }

  function bindEvents() {
    $('#openBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      openInvite();
    });
    envelope.addEventListener('click', (e) => {
      if (state.scene === 0) {
        e.stopPropagation();
        openInvite();
      }
    });
    stage.addEventListener('click', (e) => {
      if (e.target.closest('button, a, .final')) return;
      audio.unlock();
      next();
    });
    $('#skipBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      goTo(4);
    });
    $('#replayBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      fx.clear();
      audio.playMusic('musica-travessa');
      goTo(1);
    });
    soundBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      const muted = !audio.muted;
      audio.setMuted(muted);
      soundBtn.textContent = muted ? '🔇' : '🔊';
      soundBtn.setAttribute('aria-label', muted ? 'Ligar o som' : 'Desligar o som');
      soundBtn.setAttribute('aria-pressed', String(muted));
    });
    window.addEventListener('resize', () => {
      if (state.scene >= 1 && state.scene <= 3) measureBubble();
      fitSpeechZone();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (state.scene >= 1 && state.scene <= 3) measureBubble();
        fitSpeechZone();
      });
    }
    finalEl.addEventListener('scroll', () => {
      stage.classList.toggle('scrolled', finalEl.scrollTop > 24);
    }, { passive: true });
    buddy.addEventListener('click', (e) => {
      e.stopPropagation();
      poke();
    });
  }

  function init() {
    setupImages();
    fillCard();
    updateCountdown();
    bindEvents();
    fx.init();
    startBlinking(actorBody);
    startBlinking(buddyBody);
    if (audioDisabled) {
      audio.setMuted(true);
      soundBtn.textContent = '🔇';
      soundBtn.setAttribute('aria-label', 'Som desativado');
      soundBtn.setAttribute('aria-pressed', 'true');
    } else {
      audio.preload();
    }
    if (forcedScene !== null && forcedScene > 0) {
      stage.classList.add('instant');
      goTo(forcedScene, true);
      requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove('instant')));
    }
  }

  init();
})();
