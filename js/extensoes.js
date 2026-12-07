// Extensões: arquivos .js que acrescentam botões, painéis, atalhos e sugestões ao app.
// Veja extensions/LEIA-ME.md para aprender a fazer a sua.

import { db } from './db.js';
import { el, icone, aviso, confirmar, perguntar } from './util.js';
import { textoComIcones, criarWebview, notificar, servicoQuickInput, caixaDeTexto, abrirAoLado, fecharAoLado, definirCoresVSCode, criarVistaExplorer } from './vscode-compat.js';

export const MODELO_EXTENSAO = `// Minha extensão: edite à vontade e clique em "Recarregar" no painel Extensões.
// Tudo o que dá para usar está em extensions/LEIA-ME.md

export default {
  nome: 'Minha extensão',
  descricao: 'Coloca um botão que escreve no terminal.',

  ativar(app) {
    app.ui.botao({
      icone: '★',
      titulo: 'Dizer olá',
      aoClicar() {
        app.terminal.escreverLinha('Olá da minha extensão! O arquivo aberto é ' + app.editor.arquivoAtual());
      },
    });
  },
};
`;

const CHAVE_ESTADO = 'cyborg-ide:extensoes-desligadas';

export class Extensoes {
  constructor(ctx) {
    this.ctx = ctx; // peças do app (editor, arquivos, hub, terminal, eventos, rodar...)
    this.lista = new Map(); // id -> registro
    this.desligadas = new Set(JSON.parse(localStorage.getItem(CHAVE_ESTADO) || '[]'));
    this.aoMudar = () => {};
  }

  salvarEstado() { localStorage.setItem(CHAVE_ESTADO, JSON.stringify([...this.desligadas])); }

  async carregarTodas() {
    // 1) da pasta extensions/ (o servidor lista os arquivos)
    try {
      const r = await fetch('api/extensoes', { cache: 'no-store' });
      if (r.ok) {
        for (const a of await r.json()) {
          const id = 'pasta:' + a.arquivo;
          this.lista.set(id, { id, origem: 'pasta', arquivo: a.arquivo, versao: a.modificado, nome: a.arquivo, descricao: '', ativa: false, descartaveis: [] });
        }
      }
    } catch { /* sem servidor: só as do app */ }
    // 2) as instaladas ou criadas dentro do app
    for (const e of await db.todos('extensoes')) {
      this.lista.set(e.id, { ...e, origem: 'app', ativa: false, descartaveis: [] });
    }
    for (const ext of this.lista.values()) {
      if (!this.desligadas.has(ext.id)) await this.ligar(ext.id, { silencioso: true });
    }
    this.aoMudar();
  }

  listar() { return [...this.lista.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')); }
  obter(id) { return this.lista.get(id); }

  async ligar(id, { silencioso = false } = {}) {
    const ext = this.lista.get(id);
    if (!ext || ext.ativa) return;
    ext.erro = null;
    let url;
    try {
      if (ext.origem === 'pasta') url = new URL(`extensions/${encodeURIComponent(ext.arquivo)}?v=${ext.versao}`, location.href).href;
      else url = URL.createObjectURL(new Blob([ext.codigo], { type: 'text/javascript' }));
      const mod = await import(url);
      const def = mod.default || mod;
      ext.modulo = def;
      ext.nome = def.nome || ext.nome;
      ext.descricao = def.descricao || ext.descricao || '';
      ext.api = this.criarApi(ext);
      if (typeof def.ativar === 'function') await def.ativar(ext.api);
      ext.ativa = true;
      this.desligadas.delete(id);
      this.salvarEstado();
      if (ext.origem === 'app' && (ext.nomeSalvo !== ext.nome)) { ext.nomeSalvo = ext.nome; await this.gravar(ext); }
    } catch (e) {
      console.error(e);
      this.descartar(ext);
      ext.erro = e?.message || String(e);
      if (!silencioso) aviso(`A extensão "${ext.nome}" deu erro: ${ext.erro}`, 'erro', { ms: 8000 });
      this.ctx.terminal.erro(`Extensão "${ext.nome}": ${ext.erro}`);
    } finally {
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    }
    this.aoMudar();
  }

  descartar(ext) {
    for (const d of ext.descartaveis.splice(0).reverse()) {
      try { typeof d === 'function' ? d() : d?.dispose?.(); } catch (e) { console.error(e); }
    }
    ext.ativa = false;
  }

  async desligar(id) {
    const ext = this.lista.get(id);
    if (!ext) return;
    if (ext.ativa) {
      try { await ext.modulo?.desativar?.(ext.api); } catch (e) { console.error(e); }
      this.descartar(ext);
    }
    this.desligadas.add(id);
    this.salvarEstado();
    this.aoMudar();
  }

  async recarregar(id) {
    const ext = this.lista.get(id);
    if (!ext) return;
    if (ext.ativa) {
      try { await ext.modulo?.desativar?.(ext.api); } catch (e) { console.error(e); }
      this.descartar(ext);
    }
    if (ext.origem === 'pasta') {
      try {
        const r = await fetch('api/extensoes', { cache: 'no-store' });
        const a = (await r.json()).find((x) => x.arquivo === ext.arquivo);
        if (a) ext.versao = a.modificado;
      } catch { /* sem servidor */ }
    }
    await this.ligar(id);
  }

  gravar(ext) {
    return db.guardar('extensoes', { id: ext.id, nome: ext.nome, nomeSalvo: ext.nomeSalvo, codigo: ext.codigo, criado: ext.criado || Date.now() });
  }

  async nova(codigo = MODELO_EXTENSAO, nome = 'Minha extensão') {
    const id = 'app:' + Date.now().toString(36);
    const ext = { id, origem: 'app', nome, codigo, criado: Date.now(), ativa: false, descartaveis: [] };
    this.lista.set(id, ext);
    await this.gravar(ext);
    await this.ligar(id, { silencioso: true });
    return ext;
  }

  async instalarArquivo(file) {
    const codigo = await file.text();
    const ext = await this.nova(codigo, file.name.replace(/\.m?js$/i, ''));
    if (ext.erro) aviso(`Instalei "${ext.nome}", mas ela deu erro: ${ext.erro}`, 'erro', { ms: 8000 });
    else aviso(`Extensão "${ext.nome}" instalada.`, 'ok');
    return ext;
  }

  // O editor chama isto quando você muda o código de uma extensão do app
  atualizarCodigo(id, codigo) {
    const ext = this.lista.get(id);
    if (!ext || ext.codigo === codigo) return;
    ext.codigo = codigo;
    clearTimeout(ext.timer);
    ext.timer = setTimeout(() => this.gravar(ext), 400);
  }

  async remover(id) {
    await this.desligar(id);
    this.lista.delete(id);
    this.desligadas.delete(id);
    this.salvarEstado();
    await db.apagar('extensoes', id);
    this.aoMudar();
  }

  // ---------- O que a extensão recebe ----------
  criarApi(ext) {
    const c = this.ctx;
    const guardar = (d) => { ext.descartaveis.push(d); return d; };
    const prefixo = `cyborg-ide:ext:${ext.id}:`;
    const api = {
      versao: c.versao,
      sistema: () => c.sistema(),
      registrar: guardar,

      editor: {
        texto: () => c.editor.texto(),
        definirTexto: (t) => { const m = c.editor.instancia.getModel(); if (m) m.pushEditOperations([], [{ range: m.getFullModelRange(), text: t }], () => null); },
        inserir: (t) => c.editor.instancia.trigger('extensao', 'type', { text: t }),
        inserirSnippet: (t) => c.editor.instancia.getContribution('snippetController2')?.insert(t),
        selecao: () => { const m = c.editor.instancia.getModel(); const s = c.editor.instancia.getSelection(); return m && s ? m.getValueInRange(s) : ''; },
        irParaLinha: (n) => c.editor.irParaLinha(n),
        arquivoAtual: () => c.arquivoAtual(),
        aoMudar: (fn) => guardar(c.editor.instancia.onDidChangeModelContent(() => fn(c.editor.texto()))),
        // Tema do editor: crie com app.ui.temaEditor e use aqui (null volta ao tema do app)
        usarTema: (nome) => {
          c.editor.usarTema(nome);
          if (nome) guardar(() => { if (c.editor.temaExtra === nome) c.editor.usarTema(null); });
        },
        get monaco() { return c.editor.monaco; },
        get instancia() { return c.editor.instancia; },
      },

      arquivos: {
        listar: () => c.arquivos.listar().map((r) => r.nome),
        ler: (nome) => c.arquivos.ler(nome),
        salvar: async (nome, texto) => {
          if (c.arquivos.existe(nome)) { c.arquivos.atualizar(nome, texto, true); c.editor.recarregar('arq:' + nome); }
          else await c.arquivos.criar(nome, texto);
        },
        abrir: (nome, linha) => c.editor.abrir('arq:' + nome, linha),
      },

      hub: {
        conectado: () => c.hub.conectado,
        nome: () => c.hub.nome,
        sistema: () => c.hub.sistema,
        rodando: () => c.hub.rodando,
        rodar: () => c.rodar({}),
        baixar: () => c.rodar({ soBaixar: true }),
        parar: () => c.hub.parar(),
        rodarCodigo: (codigo, nome = 'extensao.py') => c.rodarCodigo(codigo, nome),
        enviar: (texto) => c.hub.enviarTexto(texto),
        enviarDados: (bytes) => c.hub.enviarDados(bytes),
        aoReceber: (fn) => guardar(c.hub.on('saida', fn)),
        aoMudarEstado: (fn) => guardar(c.hub.on('estado', fn)),
        aoMudarStatus: (fn) => guardar(c.hub.on('status', fn)),
        aoReceberDados: (fn) => guardar(c.hub.on('appdata', fn)),
        aoLerSensores: (fn) => guardar(c.hub.on('dispositivos', fn)),
      },

      terminal: {
        escrever: (t) => c.terminal.escrever(t),
        escreverLinha: (t) => c.terminal.escreverLinha(t),
        limpar: () => c.terminal.limpar(),
        texto: () => c.terminal.texto(),
        // Muda cores do terminal, ex.: { background: '#000', foreground: '#fff' }. null volta ao normal.
        cores: (obj) => {
          const x = c.terminal.xterm;
          if (!x) return;
          c.terminal.tema(c.config().tema);
          if (obj) {
            x.options.theme = { ...x.options.theme, ...obj };
            guardar(() => c.terminal.tema(c.config().tema));
          }
        },
      },

      ui: {
        icone,
        aviso: (t, tipo) => aviso(t, tipo),
        confirmar,
        perguntar,
        botao({ icone: ic = '★', titulo = '', texto, aoClicar }) {
          const b = el('button', { class: 'redondo pequeno ext', title: titulo, 'aria-label': titulo, html: icone(ic, 18) + (texto ? `<span class="rotulo">${texto}</span>` : ''), onclick: () => aoClicar?.() });
          document.getElementById('barra-ext').append(b);
          guardar(() => b.remove());
          return b;
        },
        // botoes: [{ icone, titulo, aoClicar }] aparecem no alto do painel. cheio: true tira a margem (para webviews)
        painel({ id, titulo, icone: ic = 'extensoes', criar, botoes = [], cheio = false }) {
          const chave = `ext-${ext.id}-${id || titulo}`.replace(/[^\w-]/g, '_');
          const corpo = el('div', { class: 'painel-conteudo' + (cheio ? ' cheio' : '') });
          const acoes = el('div', { class: 'painel-botoes' }, ...botoes.map((b) => el('button', { class: 'mini', title: b.titulo || '', 'aria-label': b.titulo || '', html: icone(b.icone, 16), onclick: () => b.aoClicar?.() })));
          const sec = el('section', { class: 'painel' + (cheio ? ' painel-cheio' : ''), 'data-painel': chave, hidden: true }, el('header', { class: 'painel-topo' }, el('h2', {}, titulo), acoes), corpo);
          document.getElementById('lateral').append(sec);
          const botaoAtv = el('button', { class: 'atv', 'data-painel': chave, title: titulo, 'aria-label': titulo, html: icone(ic, 22) });
          document.getElementById('atividades-ext').append(botaoAtv);
          c.registrarPainel(botaoAtv);
          guardar(() => { if (sec.hidden === false) c.mostrarPainel('arquivos'); sec.remove(); botaoAtv.remove(); });
          try { criar?.(corpo); } catch (e) { corpo.textContent = 'Erro: ' + e.message; }
          return { elemento: corpo, mostrar: () => c.mostrarPainel(chave, { alternar: false }) };
        },
        // Item no rodapé (barra de baixo). O texto aceita ícones do VS Code: '$(star) 3 cafés'.
        // lado: 'direita' ou 'esquerda'; prioridade maior fica mais à esquerda. Devolve { elemento, texto(t), titulo(t), cor(c) }
        rodape({ texto = '', titulo = '', aoClicar, lado = 'direita', prioridade = 0, cor } = {}) {
          const item = el(aoClicar ? 'button' : 'span', { class: 'rodape-item', title: titulo, onclick: aoClicar ? () => aoClicar() : null });
          item.innerHTML = textoComIcones(texto);
          item.style.order = String(-prioridade);
          if (cor) item.style.color = cor;
          document.getElementById(lado === 'esquerda' ? 'rodape-ext-esq' : 'rodape-ext').append(item);
          guardar(() => item.remove());
          return {
            elemento: item,
            texto: (t) => { item.innerHTML = textoComIcones(t); },
            titulo: (t) => { item.title = t; },
            cor: (c) => { item.style.color = c || ''; },
            mostrar: (sim = true) => { item.hidden = !sim; },
          };
        },
        // Notificação no canto, igual às do VS Code. tipo: 'info', 'aviso' ou 'erro'
        notificar: (texto, tipo = 'info') => notificar(texto, tipo, ext.nome),
        // A caixa de escolha do editor (a mesma do F1): pick(), createQuickPick(), createInputBox()
        get quickInput() { return servicoQuickInput(c.editor.instancia); },
        // Caixa para digitar um texto, como a do VS Code. Devolve o texto ou undefined
        caixaDeTexto: (opcoes) => caixaDeTexto(servicoQuickInput(c.editor.instancia), opcoes),
        // Página própria (webview) com acquireVsCodeApi(). Devolve { iframe, postMessage, definirHtml, dispose }
        webview(opcoes) { const w = criarWebview(opcoes); guardar(() => w.dispose()); return w; },
        // Seção embaixo da lista de arquivos, como as views do Explorer do VS Code
        vistaExplorer(opcoes) { const v = criarVistaExplorer({ ...opcoes, mostrarArquivos: () => c.mostrarPainel('arquivos', { alternar: false }) }); guardar(() => v.dispose()); return v; },
        // Abre um painel ao lado do editor (como as abas "ao lado" do VS Code)
        aoLado(opcoes) { const p = abrirAoLado(opcoes); guardar(() => { if (p.aberto) fecharAoLado(); }); return p; },
        // Cores do tema do VS Code (as chaves de "colors" de um tema). As webviews usam estas cores.
        coresVSCode(cores) { definirCoresVSCode(cores); if (cores) guardar(() => definirCoresVSCode(null)); },
        // CSS extra para o app inteiro
        estilo(css) {
          const s = el('style', {}, css);
          document.head.append(s);
          guardar(() => s.remove());
          return s;
        },
        // Cria um tema de cores para o editor (formato do Monaco/VS Code)
        temaEditor(nome, definicao) {
          c.editor.monaco.editor.defineTheme(nome, definicao);
        },
        // fn(nomeDoArquivo) devolve um <svg> (texto) ou null
        iconeArquivo(fn) {
          c.iconesArquivo.add(fn);
          c.redesenhar();
          guardar(() => { c.iconesArquivo.delete(fn); c.redesenhar(); });
        },
        comando({ id, nome, atalho, executar }) {
          const m = c.editor.monaco;
          let teclas;
          if (atalho) {
            teclas = 0;
            for (const p of atalho.split('+').map((s) => s.trim().toLowerCase())) {
              if (p === 'ctrl') teclas |= m.KeyMod.CtrlCmd;
              else if (p === 'shift') teclas |= m.KeyMod.Shift;
              else if (p === 'alt') teclas |= m.KeyMod.Alt;
              else if (/^f\d+$/.test(p)) teclas |= m.KeyCode[p.toUpperCase()];
              else if (/^[a-z]$/.test(p)) teclas |= m.KeyCode['Key' + p.toUpperCase()];
              else if (/^\d$/.test(p)) teclas |= m.KeyCode['Digit' + p];
            }
          }
          return guardar(c.editor.instancia.addAction({
            id: `ext.${ext.id}.${id || nome}`, label: nome, keybindings: teclas ? [teclas] : [], run: () => executar(),
          }));
        },
      },

      snippets: {
        adicionar(lista) {
          const m = c.editor.monaco;
          const itens = Array.isArray(lista) ? lista : [lista];
          return guardar(m.languages.registerCompletionItemProvider('python', {
            provideCompletionItems(model, pos) {
              const w = model.getWordUntilPosition(pos);
              const range = new m.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn);
              return {
                suggestions: itens.map((s) => ({
                  label: s.nome, kind: m.languages.CompletionItemKind.Snippet, detail: s.detalhe || 'atalho',
                  documentation: s.descricao, insertText: s.codigo, range,
                  insertTextRules: m.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                })),
              };
            },
          }));
        },
      },

      eventos: { on: (nome, fn) => guardar(c.eventos.on(nome, fn)) },

      guardar: {
        ler(chave, padrao = null) { try { const v = localStorage.getItem(prefixo + chave); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } },
        salvar(chave, valor) { localStorage.setItem(prefixo + chave, JSON.stringify(valor)); },
      },
    };
    return api;
  }

  // ---------- Painel "Extensões" ----------
  desenhar(container, { abrirCodigo }) {
    container.innerHTML = '';
    const lista = this.listar();
    if (!lista.length) container.append(el('p', { class: 'vazio' }, 'Nenhuma extensão ainda. Crie uma nova ou instale um arquivo .js.'));
    for (const ext of lista) {
      const status = ext.erro ? el('span', { class: 'ext-erro', title: ext.erro }, 'Erro') : null;
      const cartao = el('div', { class: `ext-cartao ${ext.ativa ? 'ligada' : ''}` },
        el('div', { class: 'ext-topo' },
          el('label', { class: 'chave', title: ext.ativa ? 'Desligar' : 'Ligar' },
            el('input', { type: 'checkbox', checked: ext.ativa, onchange: (e) => (e.target.checked ? this.ligar(ext.id) : this.desligar(ext.id)) }),
            el('span', { class: 'chave-trilho' })),
          el('strong', {}, ext.nome), status),
        ext.descricao ? el('p', {}, ext.descricao) : null,
        ext.erro ? el('p', { class: 'ext-erro-texto' }, ext.erro) : null,
        el('div', { class: 'ext-acoes' },
          el('span', { class: 'ext-origem' }, ext.origem === 'pasta' ? `pasta extensions/${ext.arquivo}` : 'guardada no app'),
          el('button', { class: 'mini', title: 'Recarregar', html: icone('recarregar', 15), onclick: () => this.recarregar(ext.id) }),
          ext.origem === 'app' ? el('button', { class: 'mini', title: 'Editar o código', html: icone('lapis', 15), onclick: () => abrirCodigo(ext.id) }) : null,
          ext.origem === 'app' ? el('button', { class: 'mini perigo', title: 'Remover', html: icone('lixo', 15), onclick: async () => {
            if (await confirmar(`Remover a extensão "${ext.nome}"? O código dela será apagado do app.`, { ok: 'Remover', perigo: true })) this.remover(ext.id);
          } }) : null));
      container.append(cartao);
    }
  }
}
