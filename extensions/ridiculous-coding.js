// Ridiculous Coding (merenut) — a mesma extensão do VS Code: blips, booms, letras voando,
// tremida, sons, XP, níveis e fogos. As animações, os sons, a fonte e o painel vêm da
// extensão instalada no seu VS Code; a lógica é a mesma do original.

const BASE = new URL('vscode/ridiculous/', document.baseURI).href;

const PADROES = {
  explosions: true, blips: true, chars: true, shake: true, shakeAmplitude: 6, shakeDecayMs: 120,
  sound: true, soundBackend: 'auto', fireworks: true, baseXp: 50, enableStatusBar: true, reducedEffects: false,
  'combo.maxTrail': 5, 'combo.ttl.blipMs': 400, 'combo.ttl.boomMs': 650, 'combo.ttl.newlineMs': 350,
  'combo.anim.frameMs': 50, 'combo.anim.floatEm': 0.7, 'combo.anim.scaleAdd': 0.6,
};

// ---------- Animações do Godot (.tscn + .png), lidas como no original ----------
async function lerSprite(kind) {
  const tscnText = await (await fetch(`${BASE}media/animations/${kind}.tscn`)).text();
  const atlasMap = new Map();
  for (const m of tscnText.matchAll(/\[sub_resource\s+type="AtlasTexture"\s+id="(.*?)"\][\s\S]*?region\s*=\s*Rect2\(([^)]*)\)/g)) {
    const nums = m[2].split(',').map((s) => parseFloat(s.trim()));
    if (nums.length >= 4) atlasMap.set(m[1], { x: nums[0], y: nums[1], w: nums[2], h: nums[3] });
  }
  const framesOrder = [];
  const animBlock = tscnText.match(/\[sub_resource\s+type="SpriteFrames"[\s\S]*?animations\s*=\s*\[(\{[\s\S]*?\})\][\s\S]*?\n/);
  if (animBlock) for (const sr of animBlock[1].matchAll(/SubResource\("(.*?)"\)/g)) framesOrder.push(sr[1]);
  const speedMatch = tscnText.match(/"speed"\s*:\s*([0-9.]+)/);
  const fps = speedMatch ? Math.max(1, parseFloat(speedMatch[1])) : 24;
  const frames = framesOrder.map((id) => atlasMap.get(id)).filter(Boolean);
  if (!frames.length && atlasMap.size) frames.push(...atlasMap.values());
  let sheetW = 0;
  let sheetH = 0;
  for (const f of frames) { sheetW = Math.max(sheetW, f.x + f.w); sheetH = Math.max(sheetH, f.y + f.h); }
  return { frames, sheetW, sheetH, fps, png: `${BASE}media/animations/${kind}.png` };
}

export default {
  nome: 'Ridiculous Coding',
  descricao: 'Blips, booms, fireworks, XP and levels ✨',

  ativar(app) {
    const m = app.editor.monaco;
    const ed = app.editor.instancia;
    const guardado = (k, p) => app.guardar.ler(k, p);
    let cfg = { ...PADROES, ...guardado('settings', {}) };
    const settings = () => ({
      explosions: cfg.explosions, blips: cfg.blips, chars: cfg.chars, shake: cfg.shake, shakeAmplitude: cfg.shakeAmplitude,
      shakeDecayMs: cfg.shakeDecayMs, sound: cfg.sound, soundBackend: cfg.soundBackend, fireworks: cfg.fireworks,
      baseXp: cfg.baseXp, enableStatusBar: cfg.enableStatusBar, reducedEffects: cfg.reducedEffects,
    });

    // ---------- XPService ----------
    const xp = {
      baseXp: cfg.baseXp,
      xp: guardado('xp', 0),
      level: guardado('level', 1),
      xpNextAbs: guardado('xpNextAbs', null),
      get xpStartOfLevel() { return guardado('xpLevelStart', 0); },
      setXpStartOfLevel(v) { app.guardar.salvar('xpLevelStart', v); },
      get progress() { const s = this.xpStartOfLevel; return { current: this.xp - s, max: this.xpNextAbs - s }; },
      addXp(n) {
        this.xp += n;
        let leveledUp = false;
        if (this.xp >= this.xpNextAbs) {
          this.level += 1;
          this.setXpStartOfLevel(this.xp);
          this.xpNextAbs = this.xp + Math.round((this.baseXp * this.level) / 10) * 10;
          leveledUp = true;
        }
        this.persist();
        return leveledUp;
      },
      reset() { this.level = 1; this.xp = 0; this.setXpStartOfLevel(0); this.xpNextAbs = 2 * this.baseXp; this.persist(); },
      setBaseXp(base) {
        this.baseXp = base;
        if (this.level <= 1 && this.xp === 0) this.xpNextAbs = 2 * this.baseXp;
        else if (this.xp >= this.xpNextAbs) this.xpNextAbs = this.xp + Math.round((this.baseXp * this.level) / 10) * 10;
        this.persist();
      },
      persist() { app.guardar.salvar('xp', this.xp); app.guardar.salvar('level', this.level); app.guardar.salvar('xpNextAbs', this.xpNextAbs); },
    };
    if (xp.xpNextAbs == null) xp.xpNextAbs = 2 * xp.baseXp;
    if (xp.xpNextAbs < xp.xp) xp.xpNextAbs = xp.xp + Math.round((xp.baseXp * xp.level) / 10) * 10;

    // ---------- Sons (como o "native helper": tocam sem precisar clicar no painel) ----------
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let actx = null;
    const buffers = {};
    async function carregarSons() {
      try {
        actx = actx || new AudioCtx();
        for (const k of ['blip', 'boom', 'fireworks']) {
          const ab = await (await fetch(`${BASE}media/sound/${k}.wav`)).arrayBuffer();
          buffers[k] = await actx.decodeAudioData(ab);
        }
      } catch { /* sem som */ }
    }
    void carregarSons();
    const destravar = () => { if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); };
    window.addEventListener('keydown', destravar, true);
    window.addEventListener('pointerdown', destravar, true);
    app.registrar(() => { window.removeEventListener('keydown', destravar, true); window.removeEventListener('pointerdown', destravar, true); actx?.close?.(); });
    function tocar(event) {
      try {
        const buf = buffers[event.type];
        if (!actx || !buf) return;
        if (actx.state === 'suspended') actx.resume().catch(() => {});
        const src = actx.createBufferSource();
        src.buffer = buf;
        if (typeof event.pitch === 'number') src.playbackRate.value = Math.max(0.5, Math.min(3.0, event.pitch));
        const gain = actx.createGain();
        gain.gain.value = 0.5;
        src.connect(gain).connect(actx.destination);
        src.start();
      } catch { /* ignora */ }
    }
    function playSound(event, enabled) { if (enabled) tocar(event); }

    // ---------- Painel (o webview original) ----------
    let webview = null;
    const post = (msg) => webview?.postMessage(msg);
    const htmlPainel = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${BASE}webview/panel.css" rel="stylesheet">
<title>Ridiculous Coding</title>
</head>
<body>
  <div class="container">
    <header class="header">
      <img class="logo" src="${BASE}media/icons/icon.svg" alt="Ridiculous Coding" />
      <div class="title">
        <h1>Ridiculous Coding</h1>
        <p class="subtitle">Blips, booms, fireworks, XP and levels ✨</p>
      </div>
    </header>

    <section class="card">
      <h2 class="card-title">Effects</h2>
      <div class="notice" id="soundNotice" role="button" tabindex="0" title="Click to enable sound">🔊 Click anywhere in this panel to enable sound</div>
      <div class="toggles">
        <label class="toggle-pill"><input id="explosions" type="checkbox"><span>Explosions</span></label>
        <label class="toggle-pill"><input id="blips" type="checkbox"><span>Blips</span></label>
        <label class="toggle-pill"><input id="chars" type="checkbox"><span>Char labels</span></label>
        <label class="toggle-pill"><input id="shake" type="checkbox"><span>Shake</span></label>
        <label class="toggle-pill"><input id="sound" type="checkbox"><span>Sound</span></label>
        <label class="toggle-pill"><input id="fireworks" type="checkbox"><span>Fireworks</span></label>
        <label class="toggle-pill"><input id="reducedEffects" type="checkbox"><span>Reduced Effects</span></label>
      </div>
    </section>

    <section class="card xp">
      <h2 class="card-title">Progress</h2>
      <div class="labels">
        <div id="levelLabel" class="badge">Level: 1</div>
        <div id="xpLabel" class="muted">XP: 0 / 100</div>
      </div>
      <div class="bar"><div id="barInner"></div></div>
      <div class="row">
        <button id="resetBtn" class="btn">Reset</button>
        <button id="testFireworks" class="btn ghost" title="Test fireworks">🎆 Test Fireworks</button>
      </div>
      <canvas id="fwCanvas" class="hidden"></canvas>
    </section>
  </div>

  <script src="${BASE}webview/panel.js"></script>
</body>
</html>`;

    const audioBackend = { configured: 'auto', active: 'nativeHelper', note: 'Native helper audio is active in this local desktop session.' };
    const pushState = () => post({ type: 'state', xp: xp.xp, level: xp.level, xpNext: xp.xpNextAbs, xpLevelStart: xp.xpStartOfLevel });

    function updateSetting(key, value) {
      if (!(key in PADROES)) return;
      const antes = cfg.reducedEffects;
      cfg = { ...cfg, [key]: value };
      const salvo = { ...guardado('settings', {}), [key]: value };
      app.guardar.salvar('settings', salvo);
      onConfig(antes);
    }
    function onConfig(oldReducedEffects) {
      if (!oldReducedEffects && cfg.reducedEffects) clearAllDecorations();
      xp.setBaseXp(cfg.baseXp);
      pushState();
      updateStatus();
      post({ type: 'state', xp: xp.xp, level: xp.level, xpNext: xp.xpNextAbs, xpLevelStart: xp.xpStartOfLevel });
    }

    const vista = app.ui.vistaExplorer({
      titulo: 'Ridiculous Coding',
      altura: 330,
      criar(corpo) {
        webview = app.ui.webview({
          fundo: 'var(--painel)',
          aoReceber(msg) {
            switch (msg?.type) {
              case 'ready':
                post({ type: 'init', settings: settings(), xp: xp.xp, level: xp.level, xpNext: xp.xpNextAbs ?? 100, xpLevelStart: xp.xpStartOfLevel, audioBackend, soundUris: undefined });
                break;
              case 'toggle': updateSetting(msg.key, msg.value); break;
              case 'resetXp': resetXp(); break;
              case 'testFireworks': testFireworks(); break;
              case 'requestState': pushState(); break;
            }
          },
        });
        corpo.append(webview.iframe);
        webview.definirHtml(htmlPainel);
      },
    });

    // ---------- Barra de status ----------
    const status = app.ui.rodape({ lado: 'esquerda', prioridade: 100, aoClicar: () => vista.mostrar() });
    function updateStatus() {
      if (!cfg.enableStatusBar) { status.mostrar(false); return; }
      const prog = xp.progress;
      status.texto(`$(rocket) RC Lv ${xp.level} — ${prog.current}/${prog.max} XP`);
      status.titulo(`Ridiculous Coding\nLevel ${xp.level}\n${prog.current}/${prog.max} XP`);
      status.mostrar(true);
    }
    updateStatus();

    function resetXp() {
      xp.reset();
      pushState();
      updateStatus();
      if (cfg.fireworks) {
        playSound({ type: 'fireworks' }, cfg.sound && !cfg.reducedEffects);
        post({ type: 'fireworks', enabled: false });
      }
    }
    function testFireworks() {
      playSound({ type: 'fireworks' }, cfg.sound && !cfg.reducedEffects);
      post({ type: 'fireworks', enabled: false });
    }
    const toggle = (key) => updateSetting(key, !cfg[key]);

    app.ui.comando({ id: 'ridiculousCoding.showPanel', nome: 'Ridiculous Coding: Show Panel', executar: () => vista.mostrar() });
    app.ui.comando({ id: 'ridiculousCoding.resetXp', nome: 'Ridiculous Coding: Reset XP', executar: resetXp });
    app.ui.comando({ id: 'ridiculousCoding.toggleExplosions', nome: 'Ridiculous Coding: Toggle Explosions', executar: () => toggle('explosions') });
    app.ui.comando({ id: 'ridiculousCoding.toggleBlips', nome: 'Ridiculous Coding: Toggle Blips', executar: () => toggle('blips') });
    app.ui.comando({ id: 'ridiculousCoding.toggleChars', nome: 'Ridiculous Coding: Toggle Char Labels', executar: () => toggle('chars') });
    app.ui.comando({ id: 'ridiculousCoding.toggleShake', nome: 'Ridiculous Coding: Toggle Shake', executar: () => toggle('shake') });
    app.ui.comando({ id: 'ridiculousCoding.toggleSound', nome: 'Ridiculous Coding: Toggle Sound', executar: () => toggle('sound') });
    app.ui.comando({ id: 'ridiculousCoding.testFireworks', nome: 'Ridiculous Coding: Test Fireworks', executar: testFireworks });
    app.ui.comando({ id: 'ridiculousCoding.toggleFireworks', nome: 'Ridiculous Coding: Toggle Fireworks', executar: () => toggle('fireworks') });
    app.ui.comando({ id: 'ridiculousCoding.toggleReducedEffects', nome: 'Ridiculous Coding: Toggle Reduced Effects', executar: () => toggle('reducedEffects') });

    // ---------- EffectManager (no editor) ----------
    const fonte = new FontFace('GravityBold8', `url(${BASE}media/font/GravityBold8.ttf)`);
    fonte.load().then((f) => document.fonts.add(f)).catch(() => {});
    app.registrar(() => { try { document.fonts.delete(fonte); } catch { /* ignora */ } });

    const camada = document.createElement('div');
    camada.className = 'rc-camada';
    camada.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:1000;overflow:hidden';
    const colocarCamada = () => (ed.getDomNode()?.querySelector('.overflow-guard') || ed.getDomNode())?.append(camada);
    colocarCamada();
    app.registrar(() => camada.remove());

    const fontPx = () => Math.max(8, ed.getOption(m.editor.EditorOption.fontSize) || 14);
    const lineH = () => ed.getOption(m.editor.EditorOption.lineHeight) || Math.round(fontPx() * 1.35);
    // onde fica o cursor (x) e a linha de base do texto (y), em pixels dentro do editor
    function caretPx() {
      const pos = ed.getPosition();
      const p = pos && ed.getScrolledVisiblePosition(pos);
      if (!p) return null;
      return { x: p.left, base: p.top + p.height / 2 + fontPx() * 0.35 };
    }

    const sprites = {};
    const prontos = Promise.all(['blip', 'boom', 'newline'].map(async (k) => { sprites[k] = await lerSprite(k); }));
    void prontos;

    const randomGodotColor = () => {
      const f = () => Math.round(Math.min(1, Math.random() * 2) * 255);
      return `rgb(${f()}, ${f()}, ${f()})`;
    };
    const ttlDe = (kind) => (kind === 'boom' ? cfg['combo.ttl.boomMs'] : kind === 'blip' ? cfg['combo.ttl.blipMs'] : cfg['combo.ttl.newlineMs']);

    const state = { lastBlipAt: 0, lastBoomAt: 0, active: { blip: 0, boom: 0, newline: 0 }, buffers: { blip: [], boom: [], newline: [] }, animTimers: {}, spriteTimers: {}, spriteEl: null };

    // ícones fixos (quando as letras estão desligadas)
    const ICONE = { blip: `${BASE}media/blip.svg`, boom: `${BASE}media/boom.svg`, newline: `${BASE}media/newline.svg` };

    function applyOnce(kind, label) {
      if (state.active[kind] >= 5) return;
      const c = caretPx();
      if (!c) return;
      const fp = fontPx();
      const elx = document.createElement('div');
      elx.style.cssText = `position:absolute;left:${c.x}px;top:${c.base - fp}px;height:${fp}px;width:0;transform-origin:left bottom;white-space:pre;pointer-events:none`;
      if (label) {
        const tam = fp * 18 / 20;
        elx.innerHTML = `<span style="display:inline-block;padding-left:${2 * fp / 20}px;font:${tam}px/${fp}px 'GravityBold8','Cascadia Code','Consolas',monospace;color:${randomGodotColor()}"></span>`;
        elx.firstChild.textContent = label;
        elx.style.transform = `translateY(${-1.1 * fp}px) scale(1.6)`;
      } else {
        elx.innerHTML = `<img src="${ICONE[kind]}" alt="" style="display:block;margin-left:2px;height:${fp}px">`;
      }
      camada.append(elx);
      const item = { el: elx, createdAt: Date.now(), label: !!label };
      const buf = state.buffers[kind];
      buf.push(item);
      const cap = Math.max(cfg['combo.maxTrail'], 5);
      if (buf.length > cap) buf.shift().el.remove();
      ensureAnimating(kind);
      state.active[kind]++;
      setTimeout(() => {
        const i = buf.indexOf(item);
        if (i !== -1) { buf.splice(i, 1); item.el.remove(); }
        state.active[kind] = Math.max(0, state.active[kind] - 1);
      }, ttlDe(kind));
    }

    function ensureAnimating(kind) {
      if (state.animTimers[kind]) return;
      const tick = () => {
        const buf = state.buffers[kind];
        if (!buf.length) { delete state.animTimers[kind]; return; }
        const now = Date.now();
        const ttl = ttlDe(kind);
        const fp = fontPx();
        for (const item of buf) {
          if (!item.label) continue;
          const p = Math.max(0, Math.min(1, (now - item.createdAt) / ttl));
          const y = -(1.1 + cfg['combo.anim.floatEm'] * p);
          const s = 1.6 + cfg['combo.anim.scaleAdd'] * p;
          item.el.style.transform = `translateY(${y * fp}px) scale(${s})`;
        }
        state.animTimers[kind] = setTimeout(tick, Math.max(10, cfg['combo.anim.frameMs']));
      };
      state.animTimers[kind] = setTimeout(tick, Math.max(10, cfg['combo.anim.frameMs']));
    }

    function clearSpriteAnim() {
      for (const k of Object.keys(state.spriteTimers)) { clearTimeout(state.spriteTimers[k]); delete state.spriteTimers[k]; }
      state.spriteEl?.remove();
      state.spriteEl = null;
    }

    function playSpriteAnim(kind) {
      const data = sprites[kind];
      if (!data || !data.frames.length) return;
      const c = caretPx();
      if (!c) return;
      const fp = fontPx();
      const lineEm = lineH() / fp;
      const elx = document.createElement('div');
      elx.style.cssText = `position:absolute;pointer-events:none;background-image:url(${data.png});background-repeat:no-repeat`;
      camada.append(elx);
      state.spriteEl = elx;
      const frameMs = Math.max(10, Math.round(1000 / data.fps));
      let i = 0;
      const step = () => {
        if (i >= data.frames.length) { elx.remove(); if (state.spriteEl === elx) state.spriteEl = null; delete state.spriteTimers[kind]; return; }
        const f = data.frames[i++];
        let h;
        let left;
        let top;
        if (kind === 'newline') {
          h = 1.2 * fp;
          const w = (f.w / f.h) * h;
          left = c.x - 0.6 * fp;
          top = c.base - h - 1.2 * fp;
          elx.style.width = w + 'px';
        } else {
          h = kind === 'boom' ? fp * 1.5 : fp;
          const w = Math.max(1, Math.round((f.w / f.h) * h));
          const heightEm = h / fp;
          const tyEm = heightEm / 2 - lineEm / 2;
          left = c.x - w / 2;
          top = c.base - h + tyEm * fp;
          elx.style.width = w + 'px';
        }
        const esc = h / f.h;
        elx.style.left = left + 'px';
        elx.style.top = top + 'px';
        elx.style.height = h + 'px';
        elx.style.backgroundSize = `${data.sheetW * esc}px ${data.sheetH * esc}px`;
        elx.style.backgroundPosition = `${-f.x * esc}px ${-f.y * esc}px`;
        state.spriteTimers[kind] = setTimeout(step, frameMs);
      };
      step();
    }

    // tremida: mexe o texto do editor numa direção aleatória
    const linhasTexto = () => ed.getDomNode()?.querySelector('.view-lines');
    function shake(extendMs) {
      const now = Date.now();
      const decayMs = Math.max(20, cfg.shakeDecayMs);
      state.shakeEndAt = Math.max(state.shakeEndAt ?? 0, now + Math.max(extendMs, decayMs));
      const amplitudePx = Math.max(0, Math.min(32, cfg.shakeAmplitude));
      const applyShake = () => {
        const alvo = linhasTexto();
        if (!state.shakeEndAt || Date.now() > state.shakeEndAt) {
          if (alvo) alvo.style.transform = '';
          state.shakeTimer = undefined;
          return;
        }
        const angle = Math.random() * Math.PI * 2;
        const dx = Math.round(Math.cos(angle) * amplitudePx);
        const dy = Math.round(Math.sin(angle) * amplitudePx);
        if (alvo) alvo.style.transform = `translate(${dx}px, ${dy}px)`;
        state.shakeTimer = setTimeout(applyShake, 16);
      };
      if (!state.shakeTimer) applyShake();
    }

    function showBlip(showChars, doShake, charLabel) {
      const now = Date.now();
      if (now - state.lastBlipAt >= 20) {
        state.lastBlipAt = now;
        clearSpriteAnim();
        applyOnce('blip', showChars ? charLabel : undefined);
        playSpriteAnim('blip');
      }
      if (doShake) shake(120);
    }
    function showBoom(showChars, doShake, charLabel) {
      const now = Date.now();
      if (now - state.lastBoomAt >= 100) {
        state.lastBoomAt = now;
        clearSpriteAnim();
        applyOnce('boom', showChars ? charLabel : undefined);
        playSpriteAnim('boom');
      }
      if (doShake) shake(180);
    }
    function showNewline(doShake) {
      clearSpriteAnim();
      applyOnce('newline');
      playSpriteAnim('newline');
      if (doShake) shake(140);
    }
    function clearAllDecorations() {
      for (const k of ['blip', 'boom', 'newline']) {
        clearTimeout(state.animTimers[k]);
        delete state.animTimers[k];
        state.buffers[k].forEach((i) => i.el.remove());
        state.buffers[k] = [];
        state.active[k] = 0;
      }
      clearSpriteAnim();
    }
    app.registrar(() => { clearAllDecorations(); clearTimeout(state.shakeTimer); const a = linhasTexto(); if (a) a.style.transform = ''; });

    // ---------- Digitação (onDidChangeTextDocument) ----------
    let pitchIncrease = 0;
    let pitchResetTimer;
    const PITCH_RESET_MS = 180;
    let lastLine;
    const sanitizeLabel = (ch) => (ch === '\n' ? '' : ch === '\t' ? '↹' : ch.trim() === '' ? 'SPACE' : ch);

    // O cursor do editor só anda depois deste evento; por isso o efeito roda logo em seguida.
    let mudandoTexto = false;
    app.registrar(ed.onDidChangeModelContent((e) => {
      const change = e.changes[0];
      if (!change) return;
      mudandoTexto = true;
      queueMicrotask(() => { mudandoTexto = false; aoMudarTexto(change); });
    }));
    function aoMudarTexto(change) {
      const insertedText = change.text ?? '';
      const removedChars = change.rangeLength ?? 0;
      const isInsert = insertedText.length > 0;
      const isDelete = !isInsert && removedChars > 0;
      const caret = ed.getPosition();
      const charLabel = isInsert && cfg.chars ? sanitizeLabel(insertedText[0] ?? '') : isDelete && cfg.chars ? 'BACKSPACE' : undefined;
      if (isInsert && cfg.blips && !cfg.reducedEffects) {
        showBlip(cfg.chars, cfg.shake, charLabel);
        pitchIncrease += 1.0;
        clearTimeout(pitchResetTimer);
        pitchResetTimer = setTimeout(() => { pitchIncrease = 0; }, PITCH_RESET_MS);
        const pitch = 1.0 + Math.min(20, pitchIncrease) * 0.05;
        playSound({ type: 'blip', pitch }, cfg.sound && !cfg.reducedEffects);
        const leveled = xp.addXp(1);
        if (leveled && cfg.fireworks && !cfg.reducedEffects) {
          playSound({ type: 'fireworks' }, cfg.sound && !cfg.reducedEffects);
          post({ type: 'fireworks', enabled: false });
        }
        pushState();
        updateStatus();
      } else if (isInsert) {
        xp.addXp(1);
        pushState();
        updateStatus();
      } else if (isDelete && cfg.explosions && !cfg.reducedEffects) {
        showBoom(cfg.chars, cfg.shake, charLabel);
        playSound({ type: 'boom' }, cfg.sound && !cfg.reducedEffects);
        pushState();
      }
      if (cfg.blips && insertedText.includes('\n') && !cfg.reducedEffects) showNewline(cfg.shake);
      lastLine = caret?.lineNumber;
    }
    app.registrar(ed.onDidChangeCursorSelection(() => {
      if (mudandoTexto) return;
      const now = ed.getPosition()?.lineNumber;
      if (lastLine !== undefined && now !== lastLine && cfg.blips && !cfg.reducedEffects) showNewline(cfg.shake);
      lastLine = now;
    }));
    app.registrar(ed.onDidChangeModel(() => { lastLine = undefined; colocarCamada(); }));
  },
};
