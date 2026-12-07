// Level Up Theme (Level Up Tutorials) — lê os arquivos do tema instalados no seu VS Code
// e aplica as mesmas cores no editor, no app e no terminal.
// Para trocar: F1 > "Preferences: Color Theme" (ou Ctrl+K Ctrl+T, como no VS Code).

const BASE = new URL('vscode/levelup/theme/', document.baseURI).href;
const TEMAS = [
  { label: 'Level Up', arquivo: 'levelup.json' },
  { label: 'Level Up Lighter', arquivo: 'two.json' },
  { label: 'Level Up Syntax', arquivo: 'syntax.json' },
  { label: 'Level Up Syntax Cyber', arquivo: 'syntax-cyber.json' },
];
const PADRAO_APP = 'Cyborg (tema do app)';

// ---------- JSON com comentários (o formato dos temas do VS Code) ----------
function lerJsonc(t) {
  let s = '';
  let emTexto = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (emTexto) {
      s += c;
      if (c === '\\') { s += t[++i]; continue; }
      if (c === '"') emTexto = false;
      continue;
    }
    if (c === '"') { emTexto = true; s += c; continue; }
    if (c === '/' && t[i + 1] === '/') { while (i < t.length && t[i] !== '\n') i++; s += '\n'; continue; }
    if (c === '/' && t[i + 1] === '*') { i = t.indexOf('*/', i + 2); if (i < 0) break; i++; continue; }
    s += c;
  }
  return JSON.parse(s.replace(/,(\s*[}\]])/g, '$1'));
}

// ---------- Cores ----------
function hexParaRgba(h) {
  h = h.replace('#', '');
  if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
  const n = (i) => parseInt(h.slice(i, i + 2), 16);
  return { r: n(0), g: n(2), b: n(4), a: h.length >= 8 ? n(6) / 255 : 1 };
}
// cor com transparência -> cor opaca sobre o fundo (sempre #rrggbb)
function misturar(cor, fundo) {
  const c = hexParaRgba(cor);
  const f = hexParaRgba(fundo);
  const m = (x, y) => Math.round(x * c.a + y * (1 - c.a)).toString(16).padStart(2, '0');
  return '#' + m(c.r, f.r) + m(c.g, f.g) + m(c.b, f.b);
}

// ---------- Escolha de cor como o TextMate do VS Code ----------
function prepararRegras(tokenColors) {
  const regras = [];
  let padrao = {};
  tokenColors.forEach((tc, ordem) => {
    if (!tc || !tc.settings) return;
    if (!tc.scope) { padrao = { ...padrao, ...tc.settings }; return; }
    const lista = Array.isArray(tc.scope) ? tc.scope : String(tc.scope).split(',');
    for (const sel of lista) {
      const caminho = sel.trim().split(/\s+/).filter(Boolean);
      if (caminho.length) regras.push({ caminho, settings: tc.settings, ordem });
    }
  });
  return { regras, padrao };
}
const casaEscopo = (escopo, sel) => escopo === sel || escopo.startsWith(sel + '.');
function pontuar(caminho, pilha) {
  let j = pilha.length - 1;
  let fundo = -1;
  let espec = 0;
  for (let k = caminho.length - 1; k >= 0; k--) {
    while (j >= 0 && !casaEscopo(pilha[j], caminho[k])) j--;
    if (j < 0) return null;
    if (k === caminho.length - 1) { fundo = j; espec = caminho[k].split('.').length; }
    j--;
  }
  return [fundo, espec, caminho.length];
}
function melhor(regras, pilha, prop) {
  let achou = null;
  let nota = null;
  for (const r of regras) {
    if (r.settings[prop] === undefined) continue;
    const p = pontuar(r.caminho, pilha);
    if (!p) continue;
    if (!nota || p[0] > nota[0] || (p[0] === nota[0] && (p[1] > nota[1] || (p[1] === nota[1] && p[2] >= nota[2])))) { nota = p; achou = r; }
  }
  return achou ? achou.settings[prop] : undefined;
}

// ---------- Python com os mesmos escopos do VS Code (MagicPython) ----------
const CTX = {
  raiz: ['source.python'],
  chamada: ['source.python', 'meta.function-call.python', 'meta.function-call.arguments.python'],
  def: ['source.python', 'meta.function.python'],
  params: ['source.python', 'meta.function.python', 'meta.function.parameters.python'],
  classe: ['source.python', 'meta.class.python'],
  heranca: ['source.python', 'meta.class.python', 'meta.class.inheritance.python'],
  deco: ['source.python', 'meta.function.decorator.python'],
  membro: ['source.python', 'meta.member.access.python'],
  fstr: ['source.python', 'meta.fstring.python'],
  comentario: ['source.python', 'comment.line.number-sign.python'],
};
const usados = new Map(); // nome do token -> pilha de escopos
function T(ctx, escopo) {
  const nome = `lu.${ctx}.${escopo ? escopo.replace(/\./g, '_') : 'nada'}`;
  if (!usados.has(nome)) usados.set(nome, escopo ? [...CTX[ctx], escopo] : [...CTX[ctx]]);
  return nome;
}

const BUILTIN_FUNCOES = 'abs all any ascii bin breakpoint callable chr compile copyright credits delattr dir divmod enumerate eval exec exit filter format getattr globals hasattr hash help hex id input isinstance issubclass iter len license locals map max memoryview min next oct open ord pow print quit range reload repr reversed round setattr sorted sum vars zip __import__'.split(' ');
const BUILTIN_TIPOS = 'bool bytearray bytes classmethod complex dict float frozenset int list object property set slice staticmethod str tuple type super'.split(' ');

function linguagemPython() {
  const corpo = (ctx) => [
    [/\s+/, ''],
    [/(#)(.*$)/, [T('comentario', 'punctuation.definition.comment.python'), T('raiz', 'comment.line.number-sign.python')]],
    // textos (strings)
    [/([rRuU]?)(""")/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@str_tdq' }]],
    [/([rRuU]?)(''')/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@str_tsq' }]],
    [/([fF][rR]?|[rR][fF])(""")/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@fstr_tdq' }]],
    [/([fF][rR]?|[rR][fF])(''')/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@fstr_tsq' }]],
    [/([fF][rR]?|[rR][fF])(")/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@fstr_dq' }]],
    [/([fF][rR]?|[rR][fF])(')/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@fstr_sq' }]],
    [/([bB][rR]?|[rR][bB]|[rRuU]?)(")/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@str_dq' }]],
    [/([bB][rR]?|[rR][bB]|[rRuU]?)(')/, [T(ctx, 'storage.type.string.python'), { token: T(ctx, 'punctuation.definition.string.begin.python'), next: '@str_sq' }]],
    // números
    [/\b0[xX][\da-fA-F_]+\b/, T(ctx, 'constant.numeric.hex.python')],
    [/\b0[bB][01_]+\b/, T(ctx, 'constant.numeric.bin.python')],
    [/(\b\d[\d_]*)?\.\d[\d_]*([eE][+-]?\d+)?j?\b|\b\d[\d_]*\.([eE][+-]?\d+)?j?|\b\d[\d_]*[eE][+-]?\d+j?\b/, T(ctx, 'constant.numeric.float.python')],
    [/\b\d[\d_]*j?\b/, T(ctx, 'constant.numeric.dec.python')],
    // palavras especiais
    [/\b(and|or|not|in|is)\b/, T(ctx, 'keyword.operator.logical.python')],
    [/\b(True|False|None|NotImplemented|Ellipsis)\b/, T(ctx, 'constant.language.python')],
    [/\b(import|from)\b/, T(ctx, 'keyword.control.import.python')],
    [/\b(if|elif|else|for|while|return|break|continue|pass|try|except|finally|raise|with|as|yield|await|async|match|case)\b/, T(ctx, 'keyword.control.flow.python')],
    [/\b(del|assert|exec)\b/, T(ctx, 'keyword.other.python')],
    [/\b(global|nonlocal)\b/, T(ctx, 'storage.modifier.declaration.python')],
    [/\blambda\b/, T(ctx, 'storage.type.function.lambda.python')],
    [/\b(self)\b/, T(ctx, 'variable.language.special.self.python')],
    [/\b(cls)\b/, T(ctx, 'variable.language.special.cls.python')],
    [/\b(__\w+__)(?=\s*\()/, T(ctx, 'support.function.magic.python')],
    [/\b__\w+__\b/, T(ctx, 'support.variable.magic.python')],
    [/\b(?:[A-Z]\w*(?:Error|Exception|Warning)|BaseException|StopIteration|KeyboardInterrupt|SystemExit|GeneratorExit)\b/, T(ctx, 'support.type.exception.python')],
    // chamadas: nome( ... )
    [new RegExp(`\\b(${BUILTIN_FUNCOES.join('|')})(\\s*)(\\()`), [T('chamada', 'support.function.builtin.python'), '', { token: T('chamada', 'punctuation.definition.arguments.begin.python'), next: '@chamada' }]],
    [new RegExp(`\\b(${BUILTIN_TIPOS.join('|')})(\\s*)(\\()`), [T('chamada', 'support.type.python'), '', { token: T('chamada', 'punctuation.definition.arguments.begin.python'), next: '@chamada' }]],
    [/\b([A-Z][A-Z\d]*_[A-Z\d_]*|[A-Z]{2,}[A-Z\d]*)(\s*)(\()/, [T('chamada', 'constant.other.caps.python'), '', { token: T('chamada', 'punctuation.definition.arguments.begin.python'), next: '@chamada' }]],
    [/\b([A-Za-z_]\w*)(\s*)(\()/, [T('chamada', 'meta.function-call.generic.python'), '', { token: T('chamada', 'punctuation.definition.arguments.begin.python'), next: '@chamada' }]],
    [new RegExp(`\\b(${BUILTIN_FUNCOES.join('|')})\\b`), T(ctx, 'support.function.builtin.python')],
    [new RegExp(`\\b(${BUILTIN_TIPOS.join('|')})\\b`), T(ctx, 'support.type.python')],
    [/\b_*[A-Z][_\d]*[A-Z][A-Z\d]*(_\w*)?\b/, T(ctx, 'constant.other.caps.python')],
    // .atributo e .metodo(
    [/(\.)(\s*)([A-Za-z_]\w*)(\s*)(\()/, [T('membro', 'punctuation.separator.period.python'), '', T('membro', 'meta.function-call.generic.python'), '', { token: T('chamada', 'punctuation.definition.arguments.begin.python'), next: '@chamada' }]],
    [/(\.)(\s*)([A-Za-z_]\w*)/, [T('membro', 'punctuation.separator.period.python'), '', T('membro', 'meta.attribute.python')]],
    [/[A-Za-z_]\w*/, T(ctx, null)],
    // sinais
    [/->/, T(ctx, 'punctuation.separator.annotation.result.python')],
    [/==|!=|<=|>=|<>|<|>/, T(ctx, 'keyword.operator.comparison.python')],
    [/(\*\*|\/\/|<<|>>|[-+*/%@&|^])=|:=|=/, T(ctx, 'keyword.operator.assignment.python')],
    [/\*\*|\/\/|<<|>>|[-+*/%@&|^~]/, T(ctx, 'keyword.operator.arithmetic.python')],
    [/,/, T(ctx, 'punctuation.separator.element.python')],
    [/:/, T(ctx, 'punctuation.separator.colon.python')],
    [/;/, T(ctx, 'punctuation.separator.statement.python')],
    [/\./, T(ctx, 'punctuation.separator.period.python')],
    [/\\$/, T(ctx, 'punctuation.separator.continuation.line.python')],
  ];

  const texto = (fim, tipo, f) => {
    const ctx = f ? 'fstr' : 'raiz';
    const s = f ? 'string.interpolated.python' : tipo;
    const regras = [
      [/\\(x[\da-fA-F]{2}|N\{[^}]+\}|u[\da-fA-F]{4}|U[\da-fA-F]{8}|[0-7]{1,3}|[\\'"abfnrtv]|$)/, T('raiz', 'constant.character.escape.python')],
    ];
    if (f) {
      regras.push([/\{\{|\}\}/, T('raiz', 'constant.character.escape.python')]);
      regras.push([/(\{)([^{}:!]*)(![rsa])?(:[^{}]*)?(\})/, [T('fstr', 'constant.character.format.placeholder.other.python'), T('fstr', null), T('fstr', 'storage.type.format.python'), T('fstr', 'storage.type.format.python'), T('fstr', 'constant.character.format.placeholder.other.python')]]);
    } else {
      regras.push([/%(\([\w\s]*\))?[-+# 0]*(\d+|\*)?(\.(\d+|\*))?[hlL]?[diouxXeEfFgGcrsab%]|\{\w*(\.\w+)*(\[[^\]]*\])*(![rsa])?(:[^}]*)?\}/, T('raiz', 'constant.character.format.placeholder.other.python')]);
    }
    regras.push([new RegExp(fim), { token: T(ctx, 'punctuation.definition.string.end.python'), next: '@pop' }]);
    regras.push([/[^\\{}'"%]+|./, T(ctx, s)]);
    return regras;
  };

  return {
    defaultToken: T('raiz', null),
    tokenPostfix: '',
    brackets: [
      { open: '{', close: '}', token: 'delimiter.curly' },
      { open: '[', close: ']', token: 'delimiter.bracket' },
      { open: '(', close: ')', token: 'delimiter.parenthesis' },
    ],
    tokenizer: {
      root: [
        [/^(\s*)(@)(\s*)([A-Za-z_][\w.]*)/, ['', T('deco', 'punctuation.definition.decorator.python'), '', T('deco', 'entity.name.function.decorator.python')]],
        [/\b(async)(\s+)(def)(\s+)([A-Za-z_]\w*)/, [T('def', 'storage.type.function.async.python'), '', T('def', 'storage.type.function.python'), '', { token: T('def', 'entity.name.function.python'), next: '@assinatura' }]],
        [/\b(def)(\s+)([A-Za-z_]\w*)/, [T('def', 'storage.type.function.python'), '', { token: T('def', 'entity.name.function.python'), next: '@assinatura' }]],
        [/\b(class)(\s+)([A-Za-z_]\w*)/, [T('classe', 'storage.type.class.python'), '', { token: T('classe', 'entity.name.type.class.python'), next: '@classe' }]],
        [/\(/, T('raiz', 'punctuation.parenthesis.begin.python')],
        [/\)/, T('raiz', 'punctuation.parenthesis.end.python')],
        [/\[/, T('raiz', 'punctuation.definition.list.begin.python')],
        [/\]/, T('raiz', 'punctuation.definition.list.end.python')],
        [/\{/, T('raiz', 'punctuation.definition.dict.begin.python')],
        [/\}/, T('raiz', 'punctuation.definition.dict.end.python')],
        ...corpo('raiz'),
      ],
      chamada: [
        [/\)/, { token: T('chamada', 'punctuation.definition.arguments.end.python'), next: '@pop' }],
        [/\(/, { token: T('chamada', 'punctuation.parenthesis.begin.python'), next: '@chamada' }],
        [/([A-Za-z_]\w*)(\s*)(=)(?!=)/, [T('chamada', 'variable.parameter.function-call.python'), '', T('chamada', 'keyword.operator.assignment.python')]],
        [/\[/, T('chamada', 'punctuation.definition.list.begin.python')],
        [/\]/, T('chamada', 'punctuation.definition.list.end.python')],
        [/\{/, T('chamada', 'punctuation.definition.dict.begin.python')],
        [/\}/, T('chamada', 'punctuation.definition.dict.end.python')],
        [/,/, T('chamada', 'punctuation.separator.arguments.python')],
        ...corpo('chamada'),
      ],
      assinatura: [
        [/\s+/, ''],
        [/\(/, { token: T('def', 'punctuation.definition.parameters.begin.python'), next: '@params' }],
        [/->/, T('def', 'punctuation.separator.annotation.result.python')],
        [/:/, { token: T('def', 'punctuation.section.function.begin.python'), next: '@pop' }],
        [/[A-Za-z_]\w*/, T('def', null)],
        [/./, T('def', null)],
      ],
      params: [
        [/\)/, { token: T('def', 'punctuation.definition.parameters.end.python'), next: '@pop' }],
        [/\s+/, ''],
        [/\b(self)\b/, T('params', 'variable.parameter.function.language.special.self.python')],
        [/\b(cls)\b/, T('params', 'variable.parameter.function.language.special.cls.python')],
        [/(=)/, { token: T('params', 'keyword.operator.python'), next: '@valor' }],
        [/(:)/, { token: T('params', 'punctuation.separator.annotation.python'), next: '@valor' }],
        [/,/, T('params', 'punctuation.separator.parameters.python')],
        [/\*\*|\*/, T('params', 'keyword.operator.unpacking.parameter.python')],
        [/[A-Za-z_]\w*/, T('params', 'variable.parameter.function.language.python')],
        [/./, T('params', null)],
      ],
      valor: [
        [/(?=[,)])/, { token: '', next: '@pop' }],
        [/=/, T('params', 'keyword.operator.python')],
        ...corpo('params'),
      ],
      classe: [
        [/\s+/, ''],
        [/\(/, { token: T('classe', 'punctuation.definition.inheritance.begin.python'), next: '@heranca' }],
        [/:/, { token: T('classe', 'punctuation.section.class.begin.python'), next: '@pop' }],
        [/./, T('classe', null)],
      ],
      heranca: [
        [/\)/, { token: T('classe', 'punctuation.definition.inheritance.end.python'), next: '@pop' }],
        [/\s+/, ''],
        [/,/, T('heranca', 'punctuation.separator.inheritance.python')],
        [/([A-Za-z_]\w*)(=)/, [T('heranca', 'variable.parameter.class.python'), T('heranca', 'keyword.operator.assignment.python')]],
        [/\b(object)\b/, T('heranca', 'support.type.python')],
        [/[A-Za-z_][\w.]*/, T('heranca', 'entity.other.inherited-class.python')],
        [/./, T('heranca', null)],
      ],
      str_dq: texto('"', 'string.quoted.single.python'),
      str_sq: texto("'", 'string.quoted.single.python'),
      str_tdq: texto('"""', 'string.quoted.multi.python'),
      str_tsq: texto("'''", 'string.quoted.multi.python'),
      fstr_dq: texto('"', '', true),
      fstr_sq: texto("'", '', true),
      fstr_tdq: texto('"""', '', true),
      fstr_tsq: texto("'''", '', true),
    },
  };
}

// ---------- Tema do editor (Monaco) ----------
function temaMonaco(tema) {
  const cores = tema.colors || {};
  const { regras, padrao } = prepararRegras(tema.tokenColors || []);
  const fundo = cores['editor.background'] || '#1e1e1e';
  const frente = padrao.foreground || cores['editor.foreground'] || '#d4d4d4';
  const rules = [{ token: '', foreground: misturar(frente, fundo).slice(1), background: fundo.slice(1, 7) }];
  for (const [nome, pilha] of usados) {
    const fg = melhor(regras, pilha, 'foreground') ?? frente;
    const fs = melhor(regras, pilha, 'fontStyle');
    const r = { token: nome, foreground: misturar(fg, fundo).slice(1) };
    if (fs !== undefined) r.fontStyle = fs;
    rules.push(r);
  }
  const colors = {};
  for (const [k, v] of Object.entries(cores)) if (typeof v === 'string' && /^#[\da-f]{3,8}$/i.test(v)) colors[k] = v;
  return { base: tema.type === 'light' ? 'vs' : 'vs-dark', inherit: true, rules, colors };
}

// ---------- O resto do app (barras, abas, rodapé, terminal) ----------
function cssDoApp(c) {
  const v = (...k) => { for (const x of k) if (c[x]) return c[x]; return null; };
  const fundo = v('editor.background') || '#1e1e1e';
  const opaco = (x) => (x ? misturar(x, fundo) : null);
  const vars = {
    '--fundo': opaco(v('activityBar.background', 'sideBar.background')),
    '--painel': opaco(v('sideBar.background', 'editor.background')),
    '--superficie': opaco(v('editorWidget.background', 'input.background', 'sideBar.background')),
    '--editor': opaco(fundo),
    '--borda': v('sideBar.border', 'editorGroup.border', 'panel.border'),
    '--borda-forte': v('focusBorder', 'input.border', 'editorWidget.border'),
    '--texto': opaco(v('foreground', 'editor.foreground')),
    '--texto-suave': opaco(v('descriptionForeground', 'tab.inactiveForeground')),
    '--amarelo': opaco(v('button.background', 'focusBorder')),
    '--amarelo-escuro': opaco(v('button.hoverBackground', 'button.background')),
    '--sobre-amarelo': opaco(v('button.foreground')),
    '--azul': opaco(v('focusBorder', 'textLink.foreground')),
    '--hover': v('list.hoverBackground'),
    '--vsc-notif-fundo': opaco(v('notifications.background', 'editorWidget.background')),
    '--vsc-notif-texto': opaco(v('notifications.foreground', 'foreground', 'editor.foreground')),
    '--vsc-notif-borda': v('notifications.border', 'editorWidget.border', 'widget.border'),
  };
  const linhas = Object.entries(vars).filter(([, x]) => x).map(([k, x]) => `${k}: ${x} !important;`).join(' ');
  const rodapeFundo = v('statusBar.background');
  const rodapeTexto = v('statusBar.foreground');
  return `
    :root, [data-tema] { ${linhas} color-scheme: dark; }
    #atividades { background: ${v('activityBar.background') || 'var(--fundo)'}; color: ${v('activityBar.foreground') || 'inherit'}; }
    #atividades .atv { color: ${v('activityBar.inactiveForeground') || 'var(--texto-suave)'}; }
    #atividades .atv.ativo, #atividades .atv:hover { color: ${v('activityBar.foreground') || 'var(--texto)'}; }
    #atividades .atv.ativo::before { background: ${v('activityBar.activeBorder', 'activityBar.foreground') || 'var(--amarelo)'}; }
    #lateral { background: ${v('sideBar.background') || 'var(--painel)'}; color: ${v('sideBar.foreground') || 'inherit'}; }
    .painel-topo { background: ${v('sideBar.background') || 'var(--painel)'}; }
    #abas { background: ${v('editorGroupHeader.tabsBackground') || 'var(--painel)'}; border-bottom-color: ${v('editorGroupHeader.tabsBorder', 'editorGroup.border') || 'var(--borda)'}; }
    .aba { background: ${v('tab.inactiveBackground') || 'transparent'}; color: ${v('tab.inactiveForeground') || 'var(--texto-suave)'}; border-color: ${v('tab.border') || 'var(--borda)'}; }
    .aba.ativa { background: ${v('tab.activeBackground') || 'var(--editor)'}; color: ${v('tab.activeForeground') || 'var(--texto)'}; ${v('tab.activeBorder') ? `box-shadow: inset 0 -2px 0 ${v('tab.activeBorder')};` : ''} }
    #rodape { ${rodapeFundo ? `background: ${rodapeFundo};` : ''} ${rodapeTexto ? `color: ${rodapeTexto};` : ''} border-top-color: ${v('statusBar.border') || 'transparent'}; }
    button.rodape-item:hover { background: ${v('statusBarItem.hoverBackground') || 'var(--hover)'}; color: inherit; }
    #terminal-area, #terminal-area .terminal-topo { background: ${v('panel.background', 'terminal.background') || 'var(--painel)'}; border-color: ${v('panel.border') || 'var(--borda)'}; }
    #terminal-area .terminal-topo .titulo { color: ${v('panelTitle.activeForeground') || 'inherit'}; }
    .lista li:hover, .lista .item:hover { background: ${v('list.hoverBackground') || 'var(--hover)'}; }
    ::selection { background: ${v('selection.background', 'editor.selectionBackground') || 'auto'}; }
  `;
}

function coresTerminal(c) {
  const v = (k) => c[k] || undefined;
  const t = {
    background: v('terminal.background') || v('panel.background') || v('editor.background'),
    foreground: v('terminal.foreground') || v('editor.foreground'),
    cursor: v('terminalCursor.foreground') || v('editorCursor.foreground'),
    selectionBackground: v('terminal.selectionBackground') || v('editor.selectionBackground'),
  };
  for (const cor of ['Black', 'Red', 'Green', 'Yellow', 'Blue', 'Magenta', 'Cyan', 'White']) {
    const a = v('terminal.ansi' + cor);
    const b = v('terminal.ansiBright' + cor);
    if (a) t[cor.toLowerCase()] = a;
    if (b) t['bright' + cor] = b;
  }
  for (const k of Object.keys(t)) if (!t[k]) delete t[k];
  return t;
}

export default {
  nome: 'Level Up Theme',
  descricao: 'Level Up Tutorials theme — as mesmas cores do VS Code. F1 > "Preferences: Color Theme" para trocar.',

  async ativar(app) {
    const m = app.editor.monaco;
    const carregados = {};
    for (const t of TEMAS) {
      const r = await fetch(BASE + t.arquivo);
      if (!r.ok) throw new Error('Não achei o tema Level Up no VS Code deste computador.');
      carregados[t.label] = lerJsonc(await r.text());
    }

    // Python com os escopos do VS Code (para as cores baterem). Com o tema do app, volta o normal.
    usados.clear();
    const pythonLevelUp = linguagemPython();
    const pythonOriginal = await new Promise((ok) => {
      try { window.require(['vs/basic-languages/python/python'], (mod) => ok(mod.language), () => ok(null)); } catch { ok(null); }
    });
    let usandoLevelUp = false;
    const usarPython = (levelUp) => {
      if (levelUp === usandoLevelUp) return;
      if (!levelUp && !pythonOriginal) return;
      usandoLevelUp = levelUp;
      m.languages.setMonarchTokensProvider('python', levelUp ? pythonLevelUp : pythonOriginal);
    };
    app.registrar(() => usarPython(false));

    const id = (label) => 'levelup-' + label.toLowerCase().replace(/\s+/g, '-');
    for (const t of TEMAS) app.ui.temaEditor(id(t.label), temaMonaco(carregados[t.label]));

    let estilo = null;
    function aplicar(label, guardar = true) {
      estilo?.remove();
      estilo = null;
      const tema = carregados[label];
      usarPython(!!tema);
      if (tema) {
        app.editor.usarTema(id(label));
        estilo = app.ui.estilo(cssDoApp(tema.colors || {}));
        app.terminal.cores(coresTerminal(tema.colors || {}));
        app.ui.coresVSCode(tema.colors || {});
      } else {
        app.editor.usarTema(null);
        app.terminal.cores(null);
        app.ui.coresVSCode(null);
      }
      if (guardar) app.guardar.salvar('tema', tema ? label : null);
    }
    app.registrar(() => estilo?.remove());

    // "Preferences: Color Theme": a mesma lista do VS Code, mudando enquanto você passa por cima
    async function escolherTema() {
      const qi = app.ui.quickInput;
      if (!qi) return;
      const atual = app.guardar.ler('tema', 'Level Up');
      const itens = [{ type: 'separator', label: 'dark themes' }, ...TEMAS.map((t) => ({ label: t.label })), { type: 'separator', label: 'PyBorg Code' }, { label: PADRAO_APP }];
      const qp = qi.createQuickPick();
      qp.items = itens;
      qp.placeholder = 'Select Color Theme (Up/Down Keys to Preview)';
      qp.activeItems = itens.filter((i) => i.label === (atual || PADRAO_APP));
      let aceito = false;
      qp.onDidChangeActive((a) => { if (a[0]) aplicar(a[0].label, false); });
      qp.onDidAccept(() => { aceito = true; const s = qp.selectedItems[0] || qp.activeItems[0]; if (s) aplicar(s.label); qp.hide(); });
      qp.onDidHide(() => { if (!aceito) aplicar(atual, false); qp.dispose(); });
      qp.show();
    }
    // Um só comando, com Ctrl+K Ctrl+T, como no VS Code
    const kb = app.editor.monaco;
    app.registrar(app.editor.instancia.addAction({
      id: 'workbench.action.selectTheme', label: 'Preferences: Color Theme',
      keybindings: [kb.KeyMod.chord(kb.KeyMod.CtrlCmd | kb.KeyCode.KeyK, kb.KeyMod.CtrlCmd | kb.KeyCode.KeyT)],
      run: escolherTema,
    }));

    const salvo = app.guardar.ler('tema', 'Level Up');
    aplicar(carregados[salvo] ? salvo : null, false);
  },
};
