// Peças no estilo do VS Code para as extensões: rodapé com $(ícones), notificações,
// a caixa de escolha (quick pick) do próprio editor, webviews e um painel ao lado do editor.

import { el } from './util.js';

const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// "$(star) 2 coffee's" -> ícone codicon + texto (o mesmo formato do VS Code)
export function textoComIcones(t) {
  return escapar(t).replace(/\$\(([\w-]+?)(~spin)?\)/g, (_, n, s) => `<span class="codicon codicon-${n}${s ? ' codicon-modifier-spin' : ''}"></span>`);
}

// ---------- Cores do VS Code (para as webviews) ----------
let coresTema = null; // cores do tema do VS Code em uso (null = cores do app)
const ouvintesCores = new Set();

function corApp(nome) {
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
}

export function coresVSCode() {
  const base = {
    'foreground': corApp('--texto'), 'editor.foreground': corApp('--texto'), 'editor.background': corApp('--editor'),
    'sideBar.background': corApp('--painel'), 'panel.background': corApp('--painel'), 'descriptionForeground': corApp('--texto-suave'),
    'button.background': corApp('--amarelo'), 'button.foreground': corApp('--sobre-amarelo'), 'button.hoverBackground': corApp('--amarelo-escuro'),
    'editor.inactiveSelectionBackground': corApp('--borda'), 'textLink.foreground': corApp('--azul'), 'focusBorder': corApp('--azul'),
    'editorWidget.background': corApp('--superficie'), 'widget.border': corApp('--borda'),
  };
  return { ...base, ...(coresTema || {}) };
}

export function definirCoresVSCode(cores) {
  coresTema = cores || null;
  for (const fn of ouvintesCores) fn();
}

function cssVariaveis() {
  const linhas = Object.entries(coresVSCode()).filter(([, v]) => v).map(([k, v]) => `--vscode-${k.replace(/\./g, '-')}: ${v};`);
  // mesmo esquema (claro/escuro) do app; se não bater, o navegador pinta a webview de branco
  const esquema = /^\s*light\s*$/.test(getComputedStyle(document.documentElement).colorScheme) ? 'light' : 'dark';
  return `:root { color-scheme: ${esquema} !important; }
:root {
  --vscode-font-family: "Segoe WPC", "Segoe UI", sans-serif; --vscode-font-weight: normal; --vscode-font-size: 13px;
  --vscode-editor-font-family: Consolas, "Courier New", monospace; --vscode-editor-font-size: 14px;
  ${linhas.join('\n  ')}
}`;
}

// O mesmo CSS que o VS Code coloca em toda webview
const CSS_PADRAO_WEBVIEW = `
html { scrollbar-color: var(--vscode-scrollbarSlider-background, #79797966) transparent; }
body { background-color: transparent; color: var(--vscode-editor-foreground); font-family: var(--vscode-font-family); font-weight: var(--vscode-font-weight); font-size: var(--vscode-font-size); margin: 0; padding: 0 20px; }
img, video { max-width: 100%; max-height: 100%; }
a, a code { color: var(--vscode-textLink-foreground); }
p > a { text-decoration: var(--text-link-decoration, none); }
a:hover { color: var(--vscode-textLink-activeForeground, var(--vscode-textLink-foreground)); }
code { font-family: var(--monaco-monospace-font, monospace); color: var(--vscode-textPreformat-foreground); background-color: var(--vscode-textPreformat-background); padding: 1px 3px; border-radius: 4px; }
pre code { padding: 0; }
blockquote { background: var(--vscode-textBlockQuote-background); border-color: var(--vscode-textBlockQuote-border); }
kbd { background-color: var(--vscode-keybindingLabel-background); color: var(--vscode-keybindingLabel-foreground); border-style: solid; border-width: 1px; border-radius: 3px; border-color: var(--vscode-keybindingLabel-border); border-bottom-color: var(--vscode-keybindingLabel-bottomBorder); box-shadow: inset 0 -1px 0 var(--vscode-widget-shadow); vertical-align: middle; padding: 1px 3px; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-corner { background-color: var(--vscode-editor-background); }
::-webkit-scrollbar-thumb { background-color: var(--vscode-scrollbarSlider-background, #79797966); }
::-webkit-scrollbar-thumb:hover { background-color: var(--vscode-scrollbarSlider-hoverBackground, #646464b3); }
::-webkit-scrollbar-thumb:active { background-color: var(--vscode-scrollbarSlider-activeBackground, #bfbfbf66); }
`;

let contadorWebview = 0;

// Cria uma webview: um <iframe> com acquireVsCodeApi(), as cores do VS Code e o CSS padrão.
// html: a página. aoReceber(msg): mensagens que a página manda. chaveEstado: onde guardar getState/setState.
export function criarWebview({ html = '', aoReceber, chaveEstado, fundo = 'var(--painel)' } = {}) {
  const id = 'wv' + (++contadorWebview);
  const chave = chaveEstado || `cyborg-ide:webview:${id}`;
  const iframe = el('iframe', { class: 'webview', title: 'webview' });
  iframe.style.cssText = `display:block;width:100%;height:100%;border:0;background:${fundo};color-scheme:inherit`;
  let pronta = false;
  let fila = [];

  const shim = `<script>(function(){var id=${JSON.stringify(id)},chave=${JSON.stringify(chave)};
var api={postMessage:function(m){parent.postMessage({__cyborgWebview:id,mensagem:m},'*');},
getState:function(){try{var v=localStorage.getItem(chave);return v?JSON.parse(v):undefined;}catch(e){return undefined;}},
setState:function(s){try{localStorage.setItem(chave,JSON.stringify(s));}catch(e){}return s;}};
window.acquireVsCodeApi=function(){return api;};})();<\/script>`;
  const estilos = () => `<style id="_vscode-vars">${cssVariaveis()}</style><style id="_defaultStyles">${CSS_PADRAO_WEBVIEW}</style>`;

  function montar(pagina) {
    let p = String(pagina).replace(/<meta[^>]+Content-Security-Policy[^>]*>/gi, '');
    const cabeca = shim + estilos();
    if (/<head[^>]*>/i.test(p)) p = p.replace(/<head[^>]*>/i, (m) => m + cabeca);
    else if (/<html[^>]*>/i.test(p)) p = p.replace(/<html[^>]*>/i, (m) => m + '<head>' + cabeca + '</head>');
    else p = cabeca + p;
    return p;
  }

  function definirHtml(pagina) {
    pronta = false;
    iframe.srcdoc = montar(pagina);
  }

  iframe.addEventListener('load', () => {
    pronta = true;
    const f = fila; fila = [];
    for (const m of f) iframe.contentWindow?.postMessage(m, '*');
  });

  const aoMensagem = (e) => {
    if (e.source !== iframe.contentWindow || !e.data || e.data.__cyborgWebview !== id) return;
    try { aoReceber?.(e.data.mensagem); } catch (erro) { console.error(erro); }
  };
  window.addEventListener('message', aoMensagem);

  const atualizarCores = () => {
    const d = iframe.contentDocument;
    const s = d && d.getElementById('_vscode-vars');
    if (s) s.textContent = cssVariaveis();
  };
  ouvintesCores.add(atualizarCores);

  if (html) definirHtml(html);
  return {
    iframe,
    definirHtml,
    postMessage(m) { if (pronta && iframe.contentWindow) iframe.contentWindow.postMessage(m, '*'); else fila.push(m); return Promise.resolve(true); },
    dispose() { window.removeEventListener('message', aoMensagem); ouvintesCores.delete(atualizarCores); iframe.remove(); },
  };
}

// ---------- Notificações (como as do canto do VS Code) ----------
const TEMPO_NOTIF = { info: 15000, aviso: 18000, erro: 20000 };

export function notificar(texto, tipo = 'info', fonte = '') {
  let caixa = document.getElementById('notificacoes');
  if (!caixa) { caixa = el('div', { id: 'notificacoes' }); document.body.append(caixa); }
  const icone = tipo === 'erro' ? 'error' : tipo === 'aviso' ? 'warning' : 'info';
  const item = el('div', { class: `vsc-notif ${tipo}`, role: tipo === 'erro' ? 'alert' : 'status' },
    el('span', { class: `codicon codicon-${icone} vsc-notif-icone` }),
    el('div', { class: 'vsc-notif-texto' }, String(texto ?? '')),
    el('div', { class: 'vsc-notif-acoes' },
      el('button', { class: 'codicon codicon-gear', title: fonte ? `Source: ${fonte}` : 'Configure Notification' }),
      el('button', { class: 'codicon codicon-close', title: 'Clear Notification', onclick: () => item.remove() })));
  if (fonte) item.title = `Source: ${fonte}`;
  caixa.append(item);
  while (caixa.children.length > 3) caixa.firstElementChild.remove();
  let timer = null;
  const agendar = () => { clearTimeout(timer); timer = setTimeout(() => item.remove(), TEMPO_NOTIF[tipo] || 15000); };
  item.addEventListener('mouseenter', () => clearTimeout(timer));
  item.addEventListener('mouseleave', agendar);
  agendar();
  return item;
}

// ---------- Caixa de escolha do próprio editor (a mesma do F1) ----------
export function servicoQuickInput(editor) {
  let s = editor && editor._instantiationService;
  while (s) {
    const ent = s._services && s._services._entries;
    if (ent) for (const [k, v] of ent) if (String(k) === 'quickInputService' && v && v.createQuickPick) return v;
    s = s._parent;
  }
  return null;
}

// Caixa para digitar (como showInputBox). Devolve o texto ou undefined se cancelar.
export function caixaDeTexto(qi, { value = '', prompt = '', placeHolder = '' } = {}) {
  return new Promise((resolve) => {
    const box = qi.createInputBox();
    box.value = value;
    box.prompt = prompt;
    box.placeholder = placeHolder;
    let feito = false;
    box.onDidAccept(() => { feito = true; const v = box.value; box.hide(); resolve(v); });
    box.onDidHide(() => { box.dispose(); if (!feito) resolve(undefined); });
    box.show();
  });
}

// ---------- "View" embaixo dos arquivos (como as views do Explorer do VS Code) ----------
// botoes: [{ icone (html), titulo, aoClicar }]. Devolve { elemento, corpo, mostrar(), dispose() }
export function criarVistaExplorer({ titulo, botoes = [], altura = 220, aberta = true, criar, mostrarArquivos }) {
  const painel = document.querySelector('.painel[data-painel="arquivos"]');
  const acoes = el('div', { class: 'vista-acoes' }, ...botoes.map((b) => el('button', {
    title: b.titulo || '', 'aria-label': b.titulo || '', html: b.icone || '',
    onclick: (e) => { e.stopPropagation(); b.aoClicar?.(); },
  })));
  const seta = el('span', { class: `codicon codicon-chevron-${aberta ? 'down' : 'right'}` });
  const topo = el('div', { class: 'vista-topo', role: 'button', tabindex: '0', title: titulo }, seta, el('span', { class: 'vista-titulo' }, titulo), acoes);
  const corpo = el('div', { class: 'vista-corpo' });
  corpo.style.height = altura + 'px';
  const vista = el('div', { class: 'vista-explorer' + (aberta ? '' : ' fechada') }, topo, corpo);
  const alternar = (abrir = vista.classList.contains('fechada')) => {
    vista.classList.toggle('fechada', !abrir);
    seta.className = `codicon codicon-chevron-${abrir ? 'down' : 'right'}`;
  };
  topo.addEventListener('click', () => alternar());
  topo.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alternar(); } });
  painel?.append(vista);
  try { criar?.(corpo); } catch (e) { corpo.textContent = 'Erro: ' + e.message; }
  return {
    elemento: vista, corpo,
    mostrar() { mostrarArquivos?.(); alternar(true); vista.scrollIntoView({ block: 'nearest' }); },
    dispose() { vista.remove(); },
  };
}

// ---------- Painel ao lado do editor (como ViewColumn.Beside) ----------
let lado = null;

export function abrirAoLado({ titulo = '', criar, aoFechar }) {
  fecharAoLado();
  const area = document.getElementById('area');
  const abas = document.getElementById('abas');
  const faixa = document.getElementById('faixa-disco');
  const editor = document.getElementById('editor');
  const linha = el('div', { id: 'grupos-editor' });
  const g1 = el('div', { class: 'grupo-editor' });
  area.insertBefore(linha, abas);
  g1.append(abas, faixa, editor);
  const corpo = el('div', { class: 'lado-corpo' });
  const fechar = el('button', { class: 'codicon codicon-close lado-fechar', title: 'Close (Ctrl+F4)' });
  const g2 = el('div', { class: 'grupo-editor lado' },
    el('div', { class: 'lado-abas' }, el('div', { class: 'lado-aba' }, el('span', { class: 'lado-titulo' }, titulo), fechar)),
    corpo);
  const divisor = el('div', { class: 'lado-divisor' });
  linha.append(g1, divisor, g2);
  divisor.addEventListener('pointerdown', (e) => {
    divisor.setPointerCapture(e.pointerId);
    const mover = (ev) => {
      const r = linha.getBoundingClientRect();
      const w = Math.max(160, Math.min(r.width - 200, r.right - ev.clientX));
      g2.style.flex = `0 0 ${w}px`;
    };
    const soltar = () => { divisor.removeEventListener('pointermove', mover); divisor.removeEventListener('pointerup', soltar); };
    divisor.addEventListener('pointermove', mover);
    divisor.addEventListener('pointerup', soltar);
  });
  lado = { linha, g1, abas, faixa, editor, area, aoFechar };
  fechar.addEventListener('click', () => fecharAoLado());
  try { criar?.(corpo); } catch (e) { corpo.textContent = 'Erro: ' + e.message; }
  return { elemento: corpo, fechar: () => fecharAoLado(), get aberto() { return lado && lado.linha === linha; } };
}

export function fecharAoLado() {
  if (!lado) return;
  const { linha, abas, faixa, editor, area, aoFechar } = lado;
  lado = null;
  area.insertBefore(abas, linha);
  area.insertBefore(faixa, linha);
  area.insertBefore(editor, linha);
  linha.remove();
  try { aoFechar?.(); } catch (e) { console.error(e); }
}
