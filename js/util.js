// Funções pequenas usadas no app inteiro: ícones, avisos, janelas e menus.

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) {
    if (f === null || f === undefined || f === false) continue;
    e.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return e;
}

export function debounce(fn, ms) {
  let t;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.agora = (...a) => { clearTimeout(t); fn(...a); };
  return d;
}

export function emissor() {
  const mapa = new Map();
  return {
    on(nome, fn) {
      if (!mapa.has(nome)) mapa.set(nome, new Set());
      mapa.get(nome).add(fn);
      return { dispose: () => mapa.get(nome)?.delete(fn) };
    },
    emit(nome, ...a) {
      for (const fn of [...(mapa.get(nome) || [])]) {
        try { fn(...a); } catch (e) { console.error(e); }
      }
    },
    async emitAsync(nome, ...a) {
      for (const fn of [...(mapa.get(nome) || [])]) await fn(...a);
    },
  };
}

export function tamanhoBonito(n) {
  if (n < 1024) return n + ' bytes';
  return (n / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' KB';
}

export function baixarArquivo(nome, conteudo, tipo = 'text/plain') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const a = el('a', { href: URL.createObjectURL(blob), download: nome });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Ícones (traços simples, 24x24) ----------
const P = {
  bluetooth: '<path d="M7 7l10 10-5 5V2l5 5L7 17"/>',
  rodar: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  parar: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  baixar: '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14"/>',
  repl: '<path d="M5 17l5-5-5-5M12 18h7"/>',
  arquivos: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  extensoes: '<path d="M10 4h4v3a1.5 1.5 0 0 0 3 0V4h3v6h-3a1.5 1.5 0 0 0 0 3h3v7H4v-7h3a1.5 1.5 0 0 0 0-3H4V4h3v3a1.5 1.5 0 0 0 3 0z"/>',
  config: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  ajuda: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  abrir: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3z"/><path d="M3 10h18l-2 9H5z"/>',
  importar: '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 15v4h14v-4"/>',
  salvar: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
  lixo: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  lapis: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  estrela: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z"/>',
  pontos: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
  recarregar: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  limpar: '<path d="M4 20h16M7 16l9-12 4 3-9 12H7z"/>',
  cronometro: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  grafico: '<path d="M4 4v16h16"/><path d="M7 15l4-5 3 3 5-6"/>',
  zip: '<path d="M6 3h9l4 4v14H6z"/><path d="M11 5h2M11 8h2M11 11h2M11 14h2v3h-2z"/>',
};

export function icone(nome, tamanho = 20) {
  if (typeof nome === 'string' && nome.trim().startsWith('<')) return nome;
  const p = P[nome];
  if (!p) return `<span class="icone-texto">${String(nome ?? '?')}</span>`;
  return `<svg class="icone" width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// ---------- Avisos (toasts) ----------
export function aviso(texto, tipo = 'info', { ms = 4000, acao } = {}) {
  const caixa = $('#avisos');
  const item = el('div', { class: `aviso ${tipo}`, role: tipo === 'erro' ? 'alert' : 'status' }, el('span', {}, texto));
  if (acao) item.append(el('button', { class: 'aviso-acao', onclick: () => { acao.executar(); item.remove(); } }, acao.texto));
  item.append(el('button', { class: 'aviso-fechar', title: 'Fechar', html: icone('fechar', 14), onclick: () => item.remove() }));
  caixa.append(item);
  if (ms) setTimeout(() => item.remove(), ms);
  return item;
}

// ---------- Janela (modal) ----------
export function modal({ titulo, conteudo, botoes = [{ texto: 'OK', valor: true, tipo: 'primario' }], largura = 460, aoAbrir }) {
  return new Promise((resolve) => {
    const fundo = $('#modal-fundo');
    const caixa = $('#modal');
    caixa.style.maxWidth = largura + 'px';
    caixa.innerHTML = '';
    const corpo = el('div', { class: 'modal-corpo' });
    if (typeof conteudo === 'string') corpo.innerHTML = conteudo; else if (conteudo) corpo.append(conteudo);
    const rodape = el('div', { class: 'modal-botoes' });
    const fechar = (valor) => {
      fundo.hidden = true;
      document.removeEventListener('keydown', tecla, true);
      resolve(valor);
    };
    for (const b of botoes) {
      rodape.append(el('button', { class: `botao ${b.tipo || ''}`, onclick: () => fechar(typeof b.valor === 'function' ? b.valor(corpo) : b.valor) }, b.texto));
    }
    const tecla = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fechar(undefined); }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const prim = botoes.find((b) => b.tipo?.includes('primario'));
        if (prim) fechar(typeof prim.valor === 'function' ? prim.valor(corpo) : prim.valor);
      }
    };
    document.addEventListener('keydown', tecla, true);
    caixa.append(el('h2', {}, titulo || ''), corpo, rodape);
    fundo.hidden = false;
    aoAbrir?.(corpo);
    const foco = corpo.querySelector('input, textarea, select') || rodape.querySelector('.primario');
    setTimeout(() => { foco?.focus(); foco?.select?.(); }, 30);
    fundo.onmousedown = (e) => { if (e.target === fundo) fechar(undefined); };
  });
}

export function confirmar(texto, { titulo = 'Confirmar', ok = 'OK', cancelar = 'Cancelar', perigo = false } = {}) {
  return modal({
    titulo,
    conteudo: el('p', {}, texto),
    botoes: [{ texto: cancelar, valor: false }, { texto: ok, valor: true, tipo: perigo ? 'primario perigo' : 'primario' }],
  }).then(Boolean);
}

export function perguntar(texto, valorInicial = '', { titulo = '', ok = 'OK' } = {}) {
  const input = el('input', { type: 'text', class: 'campo', value: valorInicial, spellcheck: 'false' });
  return modal({
    titulo: titulo || texto,
    conteudo: el('div', {}, titulo ? el('p', {}, texto) : null, input),
    botoes: [{ texto: 'Cancelar', valor: null }, { texto: ok, valor: () => input.value, tipo: 'primario' }],
  });
}

// ---------- Menu de contexto ----------
export function menu(x, y, itens) {
  const m = $('#menu-contexto');
  m.innerHTML = '';
  for (const it of itens) {
    if (it === '-') { m.append(el('div', { class: 'menu-sep' })); continue; }
    m.append(el('button', {
      class: `menu-item ${it.perigo ? 'perigo' : ''}`,
      disabled: it.desativado,
      onclick: () => { m.hidden = true; it.acao(); },
    }, el('span', { class: 'menu-icone', html: it.icone ? icone(it.icone, 16) : '' }), el('span', {}, it.texto)));
  }
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 6) + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 6) + 'px';
  const fora = (e) => {
    if (!m.contains(e.target)) { m.hidden = true; document.removeEventListener('mousedown', fora, true); }
  };
  setTimeout(() => document.addEventListener('mousedown', fora, true));
  m.querySelector('button')?.focus();
}

// ---------- Divisor arrastável ----------
export function divisor(barra, { alvo, eixo, min, max, chave, inverter = false, aoMudar }) {
  const salvo = Number(localStorage.getItem(chave));
  const aplicar = (v) => {
    v = Math.max(min, Math.min(max(), v));
    alvo.style[eixo === 'x' ? 'width' : 'height'] = v + 'px';
    aoMudar?.();
    return v;
  };
  if (salvo) aplicar(salvo);
  barra.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    barra.setPointerCapture(e.pointerId);
    barra.classList.add('arrastando');
    const ini = eixo === 'x' ? e.clientX : e.clientY;
    const tamIni = eixo === 'x' ? alvo.offsetWidth : alvo.offsetHeight;
    let ultimo = tamIni;
    const mover = (ev) => {
      const d = (eixo === 'x' ? ev.clientX : ev.clientY) - ini;
      ultimo = aplicar(tamIni + (inverter ? -d : d));
    };
    const soltar = () => {
      barra.classList.remove('arrastando');
      barra.removeEventListener('pointermove', mover);
      localStorage.setItem(chave, String(ultimo));
    };
    barra.addEventListener('pointermove', mover);
    barra.addEventListener('pointerup', soltar, { once: true });
  });
}
