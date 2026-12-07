// Editor de código (Monaco, o mesmo editor do VS Code) com abas.

import { el, icone } from './util.js';

export const MONACO = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs';

export function carregarMonaco() {
  return new Promise((resolve, reject) => {
    if (!window.require?.config) { reject(new Error('O editor não carregou. Na primeira vez o app precisa de internet.')); return; }
    window.MonacoEnvironment = { getWorkerUrl: () => new URL('js/monaco-worker.js', location.href).href };
    window.require.config({ paths: { vs: MONACO } });
    window.require(['vs/editor/editor.main'], () => resolve(window.monaco), reject);
  });
}

function definirTemas(monaco) {
  monaco.editor.defineTheme('cyborg-escuro', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: 'keyword', foreground: 'ff5a62' },
      { token: 'string', foreground: '9fe9f7' },
      { token: 'number', foreground: 'ffb38a' },
      { token: 'comment', foreground: '5f7a8c', fontStyle: 'italic' },
    ],
    colors: {
      'editor.background': '#0a1018', 'editorGutter.background': '#0a1018', 'editor.lineHighlightBackground': '#101a26',
      'editorLineNumber.foreground': '#3c5366', 'editorLineNumber.activeForeground': '#9fe9f7', 'editorCursor.foreground': '#6fd6ec',
      'editor.selectionBackground': '#1c3a52', 'editorIndentGuide.background1': '#16263a', 'minimap.background': '#080d14',
      'editorWidget.background': '#101824', 'editorStickyScroll.background': '#101824',
    },
  });
  monaco.editor.defineTheme('cyborg-claro', {
    base: 'vs', inherit: true,
    rules: [
      { token: 'keyword', foreground: 'c8141e', fontStyle: 'bold' },
      { token: 'string', foreground: '0d7590' },
      { token: 'number', foreground: 'b3541e' },
      { token: 'comment', foreground: '7d8d9c', fontStyle: 'italic' },
    ],
    colors: { 'editor.background': '#ffffff', 'editor.lineHighlightBackground': '#eef5f8', 'editorCursor.foreground': '#0d7fa0' },
  });
}

// Lista funções e classes do código Python (para a "Estrutura" e Ctrl+Shift+O)
export function simbolosPython(texto) {
  const linhas = texto.split('\n');
  const simbolos = [];
  linhas.forEach((l, i) => {
    const m = l.match(/^(\s*)(async\s+def|def|class)\s+([A-Za-z_]\w*)/);
    if (!m) return;
    const recuo = m[1].replace(/\t/g, '    ').length;
    let fim = i;
    for (let j = i + 1; j < linhas.length; j++) {
      const t = linhas[j];
      if (!t.trim() || /^\s*#/.test(t)) continue;
      if (t.match(/^\s*/)[0].replace(/\t/g, '    ').length <= recuo) break;
      fim = j;
    }
    simbolos.push({ nome: m[3], tipo: m[2].includes('class') ? 'classe' : 'funcao', linha: i + 1, fim: fim + 1, recuo, coluna: m[1].length + 1 });
  });
  return simbolos;
}

export class Editor {
  constructor({ container, abasEl, config, docs }) {
    this.container = container;
    this.abasEl = abasEl;
    this.docs = docs; // { ler, titulo, linguagem, info, salvar }
    this.abas = [];
    this.ativa = null;
    this.modelos = new Map();
    this.estados = new Map();
    this.config = config;
  }

  iniciar(monaco) {
    this.monaco = monaco;
    definirTemas(monaco);
    this.instancia = monaco.editor.create(this.container, {
      model: null,
      theme: this.config.tema === 'claro' ? 'cyborg-claro' : 'cyborg-escuro',
      fontFamily: '"JetBrains Mono", Consolas, monospace',
      fontSize: this.config.fonteEditor,
      fontLigatures: false,
      minimap: { enabled: this.config.minimapa },
      wordWrap: this.config.quebraLinha ? 'on' : 'off',
      automaticLayout: true,
      tabSize: 4,
      insertSpaces: true,
      detectIndentation: false,
      renderWhitespace: 'selection',
      smoothScrolling: true,
      stickyScroll: { enabled: true },
      bracketPairColorization: { enabled: true },
      fixedOverflowWidgets: true,
      scrollBeyondLastLine: false,
      padding: { top: 8 },
    });
    document.fonts?.ready.then(() => monaco.editor.remeasureFonts());

    const mon = monaco;
    mon.languages.registerDocumentSymbolProvider('python', {
      provideDocumentSymbols: (model) => simbolosPython(model.getValue()).map((s) => ({
        name: s.nome, detail: '', tags: [],
        kind: s.tipo === 'classe' ? mon.languages.SymbolKind.Class : mon.languages.SymbolKind.Function,
        range: new mon.Range(s.linha, 1, s.fim, model.getLineMaxColumn(s.fim)),
        selectionRange: new mon.Range(s.linha, s.coluna, s.linha, s.coluna + s.nome.length + 4),
      })),
    });
    // Ctrl+clique (ou F12) num nome: vai para o "def" dele, mesmo em outro arquivo do projeto
    mon.languages.registerDefinitionProvider('python', {
      provideDefinition: (model, pos) => {
        const palavra = model.getWordAtPosition(pos)?.word;
        if (!palavra) return null;
        const re = new RegExp(`^\\s*(?:async\\s+def|def|class)\\s+${palavra}\\b|^${palavra}\\s*=`);
        const modelos = [model, ...mon.editor.getModels().filter((m) => m !== model && m.getLanguageId() === 'python')];
        for (const m of modelos) {
          const linhas = m.getLinesContent();
          const i = linhas.findIndex((l) => re.test(l));
          if (i >= 0) return { uri: m.uri, range: new mon.Range(i + 1, 1, i + 1, linhas[i].length + 1) };
        }
        return null;
      },
    });

    this.instancia.onDidChangeModelContent(() => {
      const chave = this.ativa;
      if (chave) this.docs.salvar(chave, this.instancia.getValue());
    });
  }

  chaveDoModelo(model) {
    for (const [k, m] of this.modelos) if (m === model) return k;
    return null;
  }

  modelo(chave) {
    if (this.modelos.has(chave)) return this.modelos.get(chave);
    const uri = this.monaco.Uri.parse('inmemory://cyborg/' + encodeURIComponent(chave));
    const m = this.monaco.editor.createModel(this.docs.ler(chave) ?? '', this.docs.linguagem(chave), uri);
    this.modelos.set(chave, m);
    return m;
  }

  abrir(chave, linha) {
    if (!this.abas.includes(chave)) this.abas.push(chave);
    if (this.ativa && this.ativa !== chave) this.estados.set(this.ativa, this.instancia.saveViewState());
    this.ativa = chave;
    const m = this.modelo(chave);
    if (this.instancia.getModel() !== m) {
      this.instancia.setModel(m);
      const est = this.estados.get(chave);
      if (est) this.instancia.restoreViewState(est);
    }
    if (linha) this.irParaLinha(linha);
    this.desenharAbas();
    this.aoTrocar?.(chave);
  }

  fechar(chave) {
    const i = this.abas.indexOf(chave);
    if (i < 0) return;
    this.abas.splice(i, 1);
    this.estados.delete(chave);
    if (this.ativa === chave) {
      this.ativa = null;
      const prox = this.abas[i] || this.abas[i - 1];
      if (prox) this.abrir(prox); else { this.instancia.setModel(null); this.desenharAbas(); this.aoTrocar?.(null); }
    } else this.desenharAbas();
  }

  // Esquece o documento (arquivo excluído)
  descartar(chave) {
    this.fechar(chave);
    this.modelos.get(chave)?.dispose();
    this.modelos.delete(chave);
  }

  renomear(antiga, nova) {
    const m = this.modelos.get(antiga);
    if (m) {
      const texto = m.getValue();
      const estava = this.ativa === antiga;
      const i = this.abas.indexOf(antiga);
      m.dispose();
      this.modelos.delete(antiga);
      if (i >= 0) this.abas[i] = nova;
      if (estava) { this.ativa = null; this.abrir(nova); } else this.desenharAbas();
      if (this.modelos.get(nova) && this.modelos.get(nova).getValue() !== texto) this.modelos.get(nova).setValue(texto);
    }
  }

  // Troca o texto vindo de fora (ex.: arquivo do PC mudou), mantendo o desfazer (Ctrl+Z).
  recarregar(chave) {
    const m = this.modelos.get(chave);
    const texto = this.docs.ler(chave) ?? '';
    if (!m || m.getValue() === texto) return;
    m.pushEditOperations([], [{ range: m.getFullModelRange(), text: texto }], () => null);
  }

  texto(chave = this.ativa) { return chave ? this.modelo(chave).getValue() : ''; }

  irParaLinha(linha, coluna = 1) {
    this.instancia.revealLineInCenter(linha);
    this.instancia.setPosition({ lineNumber: linha, column: coluna });
    this.instancia.focus();
  }

  marcarErro(chave, linha, mensagem, dono = 'cyborg') {
    const m = this.modelos.get(chave);
    if (!m) return;
    if (!linha) { this.monaco.editor.setModelMarkers(m, dono, []); return; }
    const l = Math.min(Math.max(1, linha), m.getLineCount());
    this.monaco.editor.setModelMarkers(m, dono, [{
      severity: this.monaco.MarkerSeverity.Error, message: mensagem,
      startLineNumber: l, startColumn: m.getLineFirstNonWhitespaceColumn(l) || 1, endLineNumber: l, endColumn: m.getLineMaxColumn(l),
    }]);
  }

  limparErros(dono) {
    for (const m of this.modelos.values()) this.monaco.editor.setModelMarkers(m, dono, []);
  }

  nomeTema() { return this.temaExtra || (this.config.tema === 'claro' ? 'cyborg-claro' : 'cyborg-escuro'); }

  // Extensões podem trocar o tema do editor (null volta ao normal)
  usarTema(nome) {
    this.temaExtra = nome || null;
    this.monaco.editor.setTheme(this.nomeTema());
  }

  aplicarConfig(c) {
    this.config = c;
    this.monaco.editor.setTheme(this.nomeTema());
    this.instancia.updateOptions({ fontSize: c.fonteEditor, minimap: { enabled: c.minimapa }, wordWrap: c.quebraLinha ? 'on' : 'off' });
  }

  desenharAbas() {
    this.abasEl.innerHTML = '';
    for (const chave of this.abas) {
      const info = this.docs.info(chave);
      const aba = el('div', {
        class: `aba ${chave === this.ativa ? 'ativa' : ''}`, role: 'tab', tabindex: '0', title: info.dica || info.titulo,
        'aria-selected': chave === this.ativa ? 'true' : 'false',
        onclick: () => this.abrir(chave),
        onauxclick: (e) => { if (e.button === 1) this.fechar(chave); },
        onkeydown: (e) => { if (e.key === 'Enter') this.abrir(chave); },
      },
      info.iconeHtml || info.icone ? el('span', { class: 'aba-icone', html: info.iconeHtml || icone(info.icone, 14) }) : null,
      el('span', { class: 'aba-nome' }, info.titulo),
      info.pendente ? el('span', { class: 'aba-pendente', title: 'Mudanças ainda não salvas no PC (Ctrl+S)' }, '●') : null,
      el('button', { class: 'aba-fechar', title: 'Fechar', html: icone('fechar', 13), onclick: (e) => { e.stopPropagation(); this.fechar(chave); } }));
      this.abasEl.append(aba);
    }
    this.abasEl.querySelector('.ativa')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Comparar a versão do app com a do PC lado a lado
  comparar(container, textoOriginal, textoNovo) {
    const original = this.monaco.editor.createModel(textoOriginal, 'python');
    const novo = this.monaco.editor.createModel(textoNovo, 'python');
    const diff = this.monaco.editor.createDiffEditor(container, {
      readOnly: true, automaticLayout: true, renderSideBySide: true,
      theme: this.config.tema === 'claro' ? 'cyborg-claro' : 'cyborg-escuro', fontSize: 13,
    });
    diff.setModel({ original, modified: novo });
    return () => { diff.dispose(); original.dispose(); novo.dispose(); };
  }
}
