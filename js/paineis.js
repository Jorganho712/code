// Painéis da lateral: arquivos, funções do arquivo, configurações e ajuda.

import { $, el, icone, menu, aviso, confirmar, perguntar, modal } from './util.js';
import { simbolosPython } from './editor.js';

// ---------- Arquivos ----------
export function desenharArquivos(app) {
  const ul = $('#lista-arquivos');
  ul.innerHTML = '';
  const ativo = app.arquivoAtual();
  for (const r of app.arquivos.listar()) {
    const li = el('li', {
      class: `item ${r.nome === ativo ? 'ativo' : ''}`, role: 'option', tabindex: '0', 'aria-selected': r.nome === ativo ? 'true' : 'false',
      title: r.handle ? `${r.nome}\nLigado a um arquivo do PC (Ctrl+S salva nele)` : r.nome,
      onclick: () => app.abrirArquivo(r.nome),
      onkeydown: (e) => {
        if (e.key === 'Enter') app.abrirArquivo(r.nome);
        if (e.key === 'F2') renomear(app, r.nome);
        if (e.key === 'Delete') excluir(app, r.nome);
      },
      oncontextmenu: (e) => { e.preventDefault(); menuArquivo(app, r.nome, e.clientX, e.clientY); },
    },
    el('span', { class: 'item-icone', html: (!r.principal && app.iconeDeArquivo(r.nome)) || icone(r.principal ? 'estrela' : 'arquivos', 16) }),
    el('span', { class: 'item-nome' }, r.nome),
    r.handle ? el('span', { class: `item-link ${r.pendenteDisco ? 'pendente' : ''}`, title: r.pendenteDisco ? 'Tem mudanças que ainda não foram salvas no PC' : 'Salvo no PC', html: icone('link', 14) }) : null,
    el('button', { class: 'mini item-mais', title: 'Mais opções', html: icone('pontos', 16), onclick: (e) => {
      e.stopPropagation();
      const b = e.currentTarget.getBoundingClientRect();
      menuArquivo(app, r.nome, b.left, b.bottom);
    } }));
    ul.append(li);
  }
}

function menuArquivo(app, nome, x, y) {
  const r = app.arquivos.obter(nome);
  menu(x, y, [
    { texto: 'Abrir', icone: 'arquivos', acao: () => app.abrirArquivo(nome) },
    { texto: r.principal ? 'Deixar de ser o principal' : 'Marcar como principal (é ele que roda)', icone: 'estrela', acao: () => app.arquivos.definirPrincipal(nome) },
    '-',
    { texto: r.handle ? 'Salvar no PC (Ctrl+S)' : 'Salvar no PC como…', icone: 'salvar', acao: () => app.salvarNoPC(nome) },
    r.handle ? { texto: 'Desligar do arquivo do PC', icone: 'link', acao: () => app.arquivos.desligarDoPC(nome) } : null,
    { texto: 'Baixar uma cópia (.py)', icone: 'baixar', acao: () => app.arquivos.exportar(nome) },
    '-',
    { texto: 'Renomear (F2)', icone: 'lapis', acao: () => renomear(app, nome) },
    { texto: 'Duplicar', icone: 'copiar', acao: async () => app.abrirArquivo((await app.arquivos.duplicar(nome)).nome) },
    { texto: 'Excluir', icone: 'lixo', perigo: true, acao: () => excluir(app, nome) },
  ].filter(Boolean));
}

export async function novoArquivo(app) {
  const nome = await perguntar('Nome do arquivo novo', app.arquivos.nomeLivre('missoes.py'), { ok: 'Criar' });
  if (nome === null || nome === undefined) return;
  const v = app.arquivos.validarNome(nome);
  if (v.erro) { aviso(v.erro, 'erro'); return; }
  await app.arquivos.criar(v.nome, '');
  app.abrirArquivo(v.nome);
}

async function renomear(app, nome) {
  const novo = await perguntar('Novo nome', nome, { ok: 'Renomear' });
  if (!novo || novo === nome) return;
  const v = app.arquivos.validarNome(novo, nome);
  if (v.erro) { aviso(v.erro, 'erro'); return; }
  await app.arquivos.renomear(nome, v.nome);
}

async function excluir(app, nome) {
  const r = app.arquivos.obter(nome);
  const extra = r.handle ? ' O arquivo do PC continua lá; só sai do app.' : ' Não dá para desfazer.';
  if (!(await confirmar(`Excluir "${nome}"?${extra}`, { ok: 'Excluir', perigo: true }))) return;
  await app.arquivos.excluir(nome);
}

// ---------- Funções do arquivo (estrutura) ----------
export function desenharEstrutura(app) {
  const ul = $('#estrutura');
  const filtro = $('#filtro-estrutura').value.trim().toLowerCase();
  ul.innerHTML = '';
  const nome = app.arquivoAtual();
  if (!nome) return;
  const simbolos = simbolosPython(app.editor.texto()).filter((s) => !filtro || s.nome.toLowerCase().includes(filtro));
  if (!simbolos.length) { ul.append(el('li', { class: 'vazio' }, filtro ? 'Nada encontrado.' : 'Sem funções ainda.')); return; }
  for (const s of simbolos) {
    ul.append(el('li', {
      class: `item simbolo ${s.recuo ? 'dentro' : ''}`, tabindex: '0', title: `Linha ${s.linha}`,
      onclick: () => app.editor.irParaLinha(s.linha, s.coluna),
      onkeydown: (e) => { if (e.key === 'Enter') app.editor.irParaLinha(s.linha, s.coluna); },
    }, el('span', { class: `tipo ${s.tipo}` }, s.tipo === 'classe' ? 'C' : 'ƒ'), el('span', { class: 'item-nome' }, s.nome), el('span', { class: 'linha' }, s.linha)));
  }
}

// ---------- Configurações ----------
export function desenharConfig(app) {
  const f = $('#form-config');
  const c = app.config;
  const linha = (rotulo, campo, dica) => el('label', { class: 'cfg' }, el('span', { class: 'cfg-rotulo' }, rotulo), campo, dica ? el('small', {}, dica) : null);
  const sel = (chave, opcoes) => el('select', { class: 'campo', onchange: (e) => app.mudarConfig({ [chave]: e.target.value }) },
    ...opcoes.map(([v, t]) => el('option', { value: v, selected: c[chave] === v }, t)));
  const num = (chave, min, max) => el('input', { class: 'campo', type: 'number', min, max, value: c[chave], onchange: (e) => app.mudarConfig({ [chave]: Math.max(min, Math.min(max, Number(e.target.value) || c[chave])) }) });
  const chk = (chave) => el('input', { type: 'checkbox', checked: c[chave], onchange: (e) => app.mudarConfig({ [chave]: e.target.checked }) });
  const linhaChk = (chave, rotulo, dica) => el('label', { class: 'cfg chk' }, chk(chave), el('span', {}, rotulo, dica ? el('small', {}, dica) : null));

  f.innerHTML = '';
  f.append(
    linha('Sistema do hub', sel('sistema', [['pybricks', 'Pybricks (firmware Pybricks)'], ['spike', 'SPIKE (sistema original da LEGO)']]),
      'Ao conectar, o app descobre sozinho qual sistema o hub tem e troca se precisar.'),
    linha('Tema', sel('tema', [['escuro', 'Escuro'], ['claro', 'Claro']])),
    linha('Tamanho da letra do código', num('fonteEditor', 10, 30)),
    linha('Tamanho da letra do terminal', num('fonteTerminal', 9, 24)),
    linha('O botão Rodar roda', sel('rodar', [['atual', 'O arquivo que está aberto'], ['principal', 'O arquivo principal (★)']])),
    linhaChk('minimapa', 'Mostrar o minimapa', 'A miniatura do código no canto direito.'),
    linhaChk('quebraLinha', 'Quebrar linhas compridas'),
    linhaChk('verificarErros', 'Procurar erros enquanto digito', 'Sublinha em vermelho erros de digitação (sintaxe).'),
    linhaChk('limparAoRodar', 'Limpar o terminal ao rodar'),
    linhaChk('salvarAoRodar', 'Salvar no PC ao rodar', 'Só para arquivos ligados ao PC. Se o arquivo do PC mudou por fora, o app pergunta antes.'),
    linhaChk('reconectar', 'Reconectar sozinho se o Bluetooth cair'),
  );
}

// ---------- Ajuda ----------
export function desenharAjuda(app) {
  const atalhos = [
    ['F5', 'Rodar o programa'], ['F6', 'Parar o programa'], ['Ctrl+S', 'Salvar no PC'], ['Ctrl+F', 'Procurar no código'],
    ['Ctrl+H', 'Procurar e trocar'], ['Ctrl+/', 'Comentar / descomentar linhas'], ['Ctrl+Shift+O', 'Ir para uma função'],
    ['F12 ou Ctrl+clique', 'Ir para onde a função foi criada'], ['Alt+↑ / Alt+↓', 'Mover a linha'], ['F1', 'Todos os comandos'],
  ];
  $('#ajuda').innerHTML = '';
  $('#ajuda').append(
    el('h3', {}, 'Como começar'),
    el('ol', {},
      el('li', {}, 'Escolha no alto se o hub está com o ', el('b', {}, 'Pybricks'), ' ou com o sistema ', el('b', {}, 'SPIKE'), ' da LEGO.'),
      el('li', {}, 'Ligue o hub e clique no botão do Bluetooth. Escolha o hub na lista.'),
      el('li', {}, 'Cole ou abra o seu código e aperte ', el('b', {}, 'Rodar'), ' (F5).')),
    el('h3', {}, 'Seus arquivos'),
    el('p', {}, 'Tudo o que você digita fica guardado no app automaticamente. Use ', el('b', {}, 'Abrir do PC'),
      ' para ligar um arquivo do computador: aí o Ctrl+S grava nele. Se outro programa mudar o arquivo, o app avisa e não apaga nada sem perguntar.'),
    el('h3', {}, 'Pybricks e SPIKE'),
    el('p', {}, 'No Pybricks o app transforma o código antes de enviar e dá para usar vários arquivos (import). No SPIKE o programa vai em um slot (0 a 19) e só um arquivo por vez. O SPIKE não aceita digitar no terminal nem o REPL.'),
    el('h3', {}, 'Atalhos'),
    el('table', { class: 'atalhos' }, ...atalhos.map(([k, t]) => el('tr', {}, el('td', {}, el('kbd', {}, k)), el('td', {}, t)))),
    el('h3', {}, 'Sobre'),
    el('p', { class: 'nota' }, `PyBorg Code ${app.versao}. Compatível com hubs com firmware Pybricks (o compilador mpy-cross é do projeto Pybricks, licença MIT) e com o sistema SPIKE App 3 da LEGO (protocolo publicado pela LEGO Education). Editor Monaco e terminal xterm.js (licença MIT).`),
  );
}

// ---------- Conflito com o arquivo do PC ----------
export async function resolverConflito(app, nome, textoDisco) {
  const texto = el('p', {}, `O arquivo "${nome}" foi mudado por outro programa (por exemplo, o VS Code) e o app também tem mudanças. Qual versão você quer manter?`);
  const caixaDiff = el('div', { class: 'diff' });
  let desfazer = () => {};
  const escolha = await modal({
    titulo: 'O arquivo do PC mudou',
    largura: 980,
    conteudo: el('div', {}, texto, el('div', { class: 'diff-rotulos' }, el('span', {}, 'Versão do PC'), el('span', {}, 'Versão do app')), caixaDiff),
    aoAbrir: () => { desfazer = app.editor.comparar(caixaDiff, textoDisco, app.arquivos.ler(nome)); },
    botoes: [
      { texto: 'Cancelar', valor: null },
      { texto: 'Usar a do PC', valor: 'pc' },
      { texto: 'Manter a do app (grava no PC)', valor: 'app', tipo: 'primario' },
    ],
  });
  desfazer();
  if (escolha === 'pc') { await app.arquivos.usarVersaoDoDisco(nome); return 'pc'; }
  if (escolha === 'app') { const r = await app.arquivos.salvarNoPC(nome, { forcar: true }); return r.ok ? 'app' : null; }
  return null;
}
