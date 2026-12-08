// Cyborthon: junta todas as partes do app.

import { $, $$, el, icone, aviso, debounce, divisor, emissor, tamanhoBonito, baixarArquivo } from './util.js';
import { arquivos, MODELO_PYBRICKS, MODELO_SPIKE } from './arquivos.js';
import { compilarArquivo, compilarProjeto, compiladorPronto, importsLocais, ErroCompilacao } from './compilador.js';
import { Hub, NOME_SISTEMA } from './hub.js';
import { criarTerminal, leitorDeErros } from './terminal.js';
import { Editor, carregarMonaco } from './editor.js';
import { Extensoes } from './extensoes.js';
import { desenharArquivos, desenharEstrutura, desenharConfig, desenharAjuda, novoArquivo, resolverConflito } from './paineis.js';

const VERSAO = '1.0.0';
const CHAVE_CONFIG = 'cyborg-ide:config';
const PADRAO = {
  sistema: 'pybricks', tema: 'escuro', fonteEditor: 14, fonteTerminal: 13, rodar: 'atual', slot: 0,
  minimapa: true, quebraLinha: false, verificarErros: true, limparAoRodar: true, salvarAoRodar: true, reconectar: true,
};

let config = { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE_CONFIG) || '{}') };
const eventos = emissor();
const hub = new Hub();
let terminal;
let editor;
let extensoes;
let ocupado = false;
let ultimoRodado = null;

const iconesArquivo = new Set(); // funções das extensões: nome do arquivo -> svg

function iconeDeArquivo(nome) {
  for (const fn of iconesArquivo) {
    try { const r = fn(nome); if (r) return r; } catch { /* ignora */ }
  }
  return null;
}

function redesenhar() {
  desenharArquivos(app);
  editor?.desenharAbas();
}

const chaveArq = (nome) => 'arq:' + nome;
const ehArq = (chave) => chave?.startsWith('arq:');

const app = {
  versao: VERSAO,
  get config() { return config; },
  arquivos, hub, eventos,
  get editor() { return editor; },
  get terminal() { return terminal; },
  sistema: () => hub.sistema || config.sistema,
  arquivoAtual: () => (ehArq(editor?.ativa) ? editor.ativa.slice(4) : null),
  abrirArquivo: (nome, linha) => editor.abrir(chaveArq(nome), linha),
  mudarConfig,
  salvarNoPC,
  rodar,
  rodarCodigo,
  mostrarPainel,
  registrarPainel,
  iconeDeArquivo,
  redesenhar,
};
window.cyborg = app; // para mexer pelo console do navegador (F12), se quiser

// ---------- Configurações ----------
function mudarConfig(parcial) {
  const antes = config;
  config = { ...config, ...parcial };
  localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config));
  aplicarConfig(antes);
}

function aplicarConfig(antes = {}) {
  document.documentElement.dataset.tema = config.tema;
  document.querySelector('meta[name=theme-color]').content = config.tema === 'claro' ? '#e7edf3' : '#121c27';
  if (editor?.instancia) editor.aplicarConfig(config);
  if (terminal) { terminal.tema(config.tema); terminal.fonte(config.fonteTerminal); }
  hub.reconectarSozinho = config.reconectar;
  if (antes.verificarErros && !config.verificarErros) editor?.limparErros('sintaxe');
  desenharSistema();
  desenharConfig(app);
}

// ---------- Sistema (Pybricks / SPIKE) ----------
function desenharSistema() {
  const s = app.sistema();
  for (const b of $$('[data-sistema]')) {
    b.setAttribute('aria-checked', b.dataset.sistema === s ? 'true' : 'false');
    b.classList.toggle('ativo', b.dataset.sistema === s);
  }
  $('#slot-caixa').hidden = s !== 'spike';
  $('#slot').value = String(config.slot);
  $('#btn-repl').disabled = s === 'spike';
  $('#btn-repl').title = s === 'spike' ? 'O sistema SPIKE não tem REPL' : 'Terminal interativo do hub (REPL)';
  $('#st-sistema').textContent = NOME_SISTEMA[s];
  $('#terminal-dica').textContent = s === 'spike' ? 'No SPIKE o terminal só mostra o que o hub escreve' : hub.conectado ? 'Você pode digitar aqui para o programa (input)' : '';
}

function escolherSistema(s) {
  if (hub.conectado && hub.sistema !== s) {
    aviso(`O hub conectado está com o sistema ${NOME_SISTEMA[hub.sistema]}. Para usar ${NOME_SISTEMA[s]}, troque o sistema do hub (ex.: em code.pybricks.com ou no app SPIKE).`, 'info', { ms: 8000 });
    return;
  }
  mudarConfig({ sistema: s });
  aviso(s === 'spike' ? 'Modo SPIKE: o programa vai para o slot escolhido do hub.' : 'Modo Pybricks.', 'info', { ms: 2500 });
}

// ---------- Hub ----------
async function conectar() {
  try {
    if (hub.conectado) { await hub.desconectar(); return false; }
    const ok = await hub.conectar();
    return ok;
  } catch (e) {
    aviso(textoErroBluetooth(e), 'erro', { ms: 9000 });
    return false;
  }
}

function textoErroBluetooth(e) {
  const m = e?.message || String(e);
  if (/User cancelled|chooser/i.test(m)) return 'Conexão cancelada.';
  if (/GATT|NetworkError|connect/i.test(m)) return 'Não consegui falar com o hub. Desligue e ligue o hub e tente de novo. Se ele estiver conectado em outro programa (VS Code, app SPIKE, site do Pybricks), desconecte lá primeiro.';
  return m;
}

function desenharHub() {
  const info = $('#hub-info');
  const estado = hub.estado === 'conectado' && hub.rodando ? 'rodando' : hub.estado;
  info.dataset.estado = estado;
  $('#btn-conectar').dataset.estado = hub.estado;
  $('#btn-conectar').title = hub.conectado ? 'Desconectar o hub' : 'Conectar ao hub (Bluetooth)';
  document.body.classList.toggle('rodando', estado === 'rodando');
  if (hub.estado === 'conectado') {
    $('#hub-nome').textContent = hub.nome;
    const bat = hub.proto?.bateria;
    const textoBat = bat !== null && bat !== undefined ? `bateria ${bat}%` : hub.proto?.bateriaFraca ? 'bateria fraca' : null;
    $('#hub-detalhe').textContent = [hub.detalhe, estado === 'rodando' ? 'rodando' : 'pronto', textoBat].filter(Boolean).join(', ');
  } else if (hub.estado === 'conectando') {
    $('#hub-nome').textContent = hub.device?.name || 'Hub';
    $('#hub-detalhe').textContent = 'Conectando…';
  } else {
    $('#hub-nome').textContent = 'Nenhum hub';
    $('#hub-detalhe').textContent = 'Clique no Bluetooth para conectar';
  }
  desenharSistema();
}

// Pybricks 3.x tem erros que fazem o hub desligar sozinho (corrigidos na versão 4)
let firmwareAvisado = false;
function avisarFirmwareAntigo() {
  if (firmwareAvisado || hub.sistema !== 'pybricks') return;
  const m = /(\d+)\.(\d+)/.exec(hub.proto?.firmware || '');
  if (!m || Number(m[1]) >= 4) return;
  firmwareAvisado = true;
  const versao = `${m[1]}.${m[2]}`;
  aviso(`O firmware Pybricks deste hub é antigo (${versao}). Essa versão tem erros que fazem o hub desligar sozinho, por exemplo quando o Bluetooth desconecta. Atualize o firmware no site code.pybricks.com.`, 'erro', { ms: 15000 });
  terminal.erro(`Firmware Pybricks ${versao}: versão antiga. A versão 4 corrigiu vários casos do hub desligar sozinho. Atualize em https://code.pybricks.com (lá tem a opção de instalar o firmware no hub).`);
}

function ligarHub() {
  const lerErros = leitorDeErros((quadros, mensagem) => {
    const q = [...quadros].reverse().find((x) => arquivos.existe(x.arquivo)) || (quadros.length && ultimoRodado ? { arquivo: ultimoRodado, linha: quadros[quadros.length - 1].linha } : null);
    if (q && arquivos.existe(q.arquivo)) {
      editor.modelo(chaveArq(q.arquivo));
      editor.marcarErro(chaveArq(q.arquivo), q.linha, mensagem, 'execucao');
    }
  });
  hub.on('estado', (e) => {
    desenharHub();
    if (e === 'conectado') {
      if (hub.sistema !== config.sistema) {
        mudarConfig({ sistema: hub.sistema });
        aviso(`Este hub está com o sistema ${NOME_SISTEMA[hub.sistema]}. Troquei para esse modo.`, 'info', { ms: 6000 });
      }
      terminal.info(`Conectado a ${hub.nome} (${hub.detalhe}).`);
      avisarFirmwareAntigo();
      eventos.emit('conectado', { nome: hub.nome, sistema: hub.sistema });
    }
    if (e === 'desconectado') eventos.emit('desconectado');
  });
  let bateriaAvisada = false;
  let criticaAvisada = false;
  let dicaParado = false;
  let estavaRodando = false;
  let viuDesligando = false;
  let programaParouEm = 0;
  const hora = () => new Date().toLocaleTimeString('pt-BR');
  hub.on('status', (s) => {
    desenharHub();
    if (s.bateriaCritica && !criticaAvisada) {
      criticaAvisada = bateriaAvisada = true;
      aviso('A bateria do hub está quase acabando. Ele vai desligar sozinho para proteger a bateria. Carregue agora.', 'erro', { ms: 15000 });
    } else if ((s.bateriaFraca || (s.bateria !== undefined && s.bateria <= 15)) && !bateriaAvisada) {
      bateriaAvisada = true;
      aviso('A bateria do hub está fraca. Com bateria fraca o hub pode desligar sozinho quando você manda o programa ou quando os motores puxam força. Carregue logo.', 'erro', { ms: 12000 });
    }
    // Pybricks: sem programa rodando, o hub se desliga sozinho depois de um tempo parado
    if (hub.sistema === 'pybricks' && estavaRodando && !s.rodando && !s.desligando && !dicaParado) {
      dicaParado = true;
      aviso('O programa terminou. Dica: sem programa rodando e sem o app conectado, o hub desliga sozinho em 3 minutos. Para ele ficar ligado, deixe um programa rodando (o menu de missões, por exemplo).', 'info', { ms: 12000 });
    }
    // Diário do hub: anota no terminal o que acontece (ajuda a descobrir por que ele desliga)
    if (s.rodando && !estavaRodando) terminal.info(`[${hora()}] ▶ Programa rodando no hub.`);
    if (!s.rodando && estavaRodando) {
      programaParouEm = Date.now();
      terminal.info(`[${hora()}] ■ O programa do hub terminou.`);
    }
    if (s.desligando && !viuDesligando) {
      viuDesligando = true;
      terminal.info(`[${hora()}] ⏻ O hub avisou que vai desligar.`);
    }
    estavaRodando = s.rodando;
  });
  let estadoAntes = 'desconectado';
  hub.on('estado', (e) => {
    const antes = estadoAntes;
    estadoAntes = e;
    if (e === 'conectado') { viuDesligando = false; programaParouEm = 0; return; }
    // Só anota a queda de verdade (não cada tentativa de reconectar que falha)
    if (e !== 'desconectado' || antes !== 'conectado') return;
    const depois = programaParouEm ? (Date.now() - programaParouEm) / 1000 : null;
    terminal.info(`[${hora()}] ✖ Bluetooth desconectou` + (hub.saindo ? ' (você desconectou).' : depois !== null && depois < 15 ? ` (${depois.toFixed(1)} s depois do programa terminar).` : '.'));
    programaParouEm = 0;
    if (hub.saindo && config.sistema === 'pybricks' && !estavaRodando) {
      aviso('Desconectado. O hub está sem programa rodando: ele desliga sozinho em 3 minutos. Para deixar ligado, aperte o botão do meio do hub para começar o programa.', 'info', { ms: 12000 });
    }
  });
  hub.on('desligou', ({ bateria }) => {
    const motivo = bateria
      ? 'A bateria está fraca demais. Carregue o hub e ligue de novo.'
      : 'Pode ter sido o botão do meio segurado por 2 segundos, ou o programa terminando com o Bluetooth conectado. Veja no terminal o que aconteceu antes. Ligue no botão do meio e clique no Bluetooth.';
    aviso(`O hub desligou. ${motivo}`, 'erro', { ms: 15000 });
    terminal.info(`O hub desligou. ${motivo}`);
  });
  hub.on('estado', (e) => { if (e !== 'conectado') estavaRodando = false; });
  hub.on('saida', (t) => {
    terminal.escrever(t);
    lerErros(t);
    eventos.emit('saida', t);
  });
  hub.on('aviso', (t) => aviso(t, 'info'));
}

// ---------- Rodar ----------
function arquivoParaRodar() {
  if (config.rodar === 'principal' && arquivos.principal()) return arquivos.principal();
  return app.arquivoAtual() || arquivos.principal() || arquivos.listar()[0]?.nome || null;
}

function progresso(p, texto) {
  const caixa = $('#progresso');
  if (p === null) { caixa.hidden = true; return; }
  caixa.hidden = false;
  caixa.querySelector('.enchimento').style.width = Math.round(p * 100) + '%';
  caixa.querySelector('.texto').textContent = texto || Math.round(p * 100) + '%';
}

async function salvarLigadosAntes() {
  for (const r of arquivos.listar()) {
    if (!r.handle || !r.pendenteDisco) continue;
    try {
      const res = await arquivos.salvarNoPC(r.nome);
      if (res.conflito && !(await resolverConflito(app, r.nome, res.textoDisco))) return false;
    } catch { /* sem permissão agora: fica só no app */ }
  }
  return true;
}

function mostrarErroCompilacao(e) {
  terminal.erro(`Erro no código:\n  File "${e.arquivo}", line ${e.linha}\n${e.message}`);
  if (arquivos.existe(e.arquivo)) {
    app.abrirArquivo(e.arquivo, e.linha);
    editor.marcarErro(chaveArq(e.arquivo), e.linha, e.message, 'execucao');
  }
  aviso(`Erro na linha ${e.linha} de ${e.arquivo}: ${e.message}`, 'erro', { ms: 7000 });
}

async function rodar({ soBaixar = false } = {}) {
  if (ocupado) return;
  if (!hub.conectado) {
    const ok = await conectar();
    if (!ok || !hub.conectado) return;
  }
  const nome = arquivoParaRodar();
  if (!nome) { aviso('Crie ou abra um arquivo para rodar.', 'info'); return; }
  ocupado = true;
  document.body.classList.add('enviando');
  editor.limparErros('execucao');
  try {
    if (config.salvarAoRodar && !(await salvarLigadosAntes())) return;
    const ctx = { arquivo: nome, sistema: hub.sistema, codigo: arquivos.ler(nome), cancelado: false, cancelar(motivo) { this.cancelado = true; this.motivo = motivo; } };
    await eventos.emitAsync('antesDeRodar', ctx);
    if (ctx.cancelado) { if (ctx.motivo) aviso(ctx.motivo, 'info'); return; }
    await enviar(ctx.codigo, nome, soBaixar);
    eventos.emit('depoisDeRodar', ctx);
  } catch (e) {
    if (e instanceof ErroCompilacao) mostrarErroCompilacao(e);
    else { aviso(textoErroBluetooth(e), 'erro', { ms: 8000 }); terminal.erro(e?.message || String(e)); }
  } finally {
    ocupado = false;
    document.body.classList.remove('enviando');
    progresso(null);
  }
}

async function enviar(codigo, nome, soBaixar) {
  let dados;
  let resumo;
  if (hub.sistema === 'pybricks') {
    progresso(0, 'Preparando…');
    const { programa, modulos } = await compilarProjeto(nome, (n) => (n === nome ? codigo : arquivos.ler(n)));
    dados = programa;
    resumo = (modulos.length > 1 ? `${modulos.length} arquivos, ` : '') + tamanhoBonito(programa.length);
  } else {
    if (compiladorPronto()) await compilarArquivo(nome, codigo); // só confere erros de digitação
    const locais = importsLocais(codigo, (n) => arquivos.existe(n) && n !== nome);
    if (locais.length) terminal.erro(`Atenção: no SPIKE só vai um arquivo. O import de ${locais.join(', ')} não vai achar o outro arquivo.`);
    dados = codigo;
    resumo = `slot ${config.slot}, ${tamanhoBonito(new TextEncoder().encode(codigo).length)}`;
  }
  if (config.limparAoRodar && !soBaixar) terminal.limpar();
  terminal.info(`${soBaixar ? '💾 Salvando no hub' : '▶ Rodando'} ${nome} (${resumo})`);
  ultimoRodado = nome;
  await hub.baixar(dados, { rodar: !soBaixar, slot: config.slot, aoProgresso: (p) => progresso(p, (soBaixar ? 'Salvando ' : 'Enviando ') + Math.round(p * 100) + '%') });
  if (soBaixar) {
    if (hub.sistema === 'spike') {
      aviso(`Salvo no hub, no slot ${config.slot}. Escolha esse slot no hub e aperte o botão do meio para rodar.`, 'ok', { ms: 9000 });
      terminal.info(`Salvo no slot ${config.slot}. Ele continua no hub mesmo depois de desligar.`);
    } else {
      aviso('Salvo no hub! Para rodar sem o computador, aperte o botão do meio do hub. Para guardar de vez, desligue o hub segurando o botão do meio (não tire a bateria nem deixe ela acabar).', 'ok', { ms: 12000 });
      terminal.info('Salvo no hub. Aperte o botão do meio para rodar.');
      terminal.info('O Pybricks grava o programa de vez quando o hub é desligado pelo botão do meio. Se a bateria for tirada ou acabar de repente, o programa pode se perder.');
    }
  }
}

// Usado pelas extensões: roda um código qualquer sem criar arquivo
async function rodarCodigo(codigo, nome = 'extensao.py') {
  if (!hub.conectado) throw new Error('Conecte o hub primeiro.');
  if (hub.sistema === 'pybricks') {
    const { programa } = await compilarProjeto(nome, (n) => (n === nome ? codigo : arquivos.ler(n)));
    await hub.baixar(programa, { rodar: true });
  } else {
    await hub.baixar(codigo, { rodar: true, slot: config.slot });
  }
}

async function parar() {
  try { await hub.parar(); } catch (e) { aviso(e.message, 'erro'); }
}

async function repl() {
  try {
    await hub.repl();
    terminal.focar();
    terminal.info('REPL ligado: digite comandos Python aqui no terminal.');
  } catch (e) { aviso(e.message, 'erro'); }
}

// ---------- Salvar no PC ----------
async function salvarNoPC(nome = app.arquivoAtual()) {
  if (!nome) return;
  try {
    const r = await arquivos.salvarNoPC(nome);
    if (r.conflito) await resolverConflito(app, nome, r.textoDisco);
    else if (r.semPermissao) aviso('O navegador não deixou gravar no arquivo do PC.', 'erro');
    else if (r.ok) aviso(r.baixado ? `${nome} baixado.` : `${nome} salvo no PC.`, 'ok', { ms: 1800 });
  } catch (e) {
    if (e.name !== 'AbortError') aviso('Não consegui salvar: ' + e.message, 'erro');
  }
}

async function conferirDisco() {
  const faixa = $('#faixa-disco');
  for (const chave of editor.abas.filter(ehArq)) {
    const nome = chave.slice(4);
    if (!arquivos.obter(nome)?.handle) continue;
    const r = await arquivos.verificarDisco(nome).catch(() => ({ ok: true }));
    if (r.recarregado) aviso(`${nome} foi atualizado com a versão do PC.`, 'info', { ms: 2500 });
    if (r.conflito) {
      faixa.hidden = false;
      faixa.innerHTML = '';
      faixa.append(el('span', {}, `"${nome}" foi mudado fora do app e aqui também.`),
        el('button', { class: 'botao', onclick: async () => { faixa.hidden = true; await resolverConflito(app, nome, r.textoDisco); } }, 'Comparar e escolher'),
        el('button', { class: 'mini', html: icone('fechar', 14), title: 'Fechar', onclick: () => { faixa.hidden = true; } }));
      return;
    }
  }
}

// ---------- Painéis ----------
// alternar: clicar no painel que já está aberto fecha a lateral (como no VS Code)
function mostrarPainel(nome, { alternar = true } = {}) {
  const lateral = $('#lateral');
  const botao = $(`.atv[data-painel="${nome}"]`);
  const jaAtivo = botao?.classList.contains('ativo') && !lateral.hidden;
  if (jaAtivo && !alternar) return;
  if (jaAtivo) { lateral.hidden = true; $('#div-lateral').hidden = true; botao.classList.remove('ativo'); terminal?.ajustar(); return; }
  lateral.hidden = false;
  $('#div-lateral').hidden = false;
  for (const b of $$('.atv[data-painel]')) b.classList.toggle('ativo', b.dataset.painel === nome);
  for (const p of $$('#lateral > .painel')) p.hidden = p.dataset.painel !== nome;
  if (nome === 'extensoes') desenharExtensoes();
}

function registrarPainel(botao) {
  if (botao.dataset.registrado) return; // os botões das extensões já chegam registrados
  botao.dataset.registrado = '1';
  botao.addEventListener('click', () => mostrarPainel(botao.dataset.painel));
}

function desenharExtensoes() {
  extensoes?.desenhar($('#lista-extensoes'), { abrirCodigo: (id) => editor.abrir('ext:' + id) });
}

function atualizarRodape() {
  const nome = app.arquivoAtual();
  const r = nome ? arquivos.obter(nome) : null;
  $('#st-arquivo').textContent = editor?.ativa?.startsWith('ext:') ? 'Código de extensão (Ctrl+S aplica)' : nome || '';
  $('#st-salvo').textContent = !r ? '' : r.handle ? (r.pendenteDisco ? 'Guardado no app; falta salvar no PC (Ctrl+S)' : 'Salvo no PC') : 'Guardado no app';
  $('#st-salvo').classList.toggle('pendente', Boolean(r?.pendenteDisco));
}

// ---------- Início ----------
async function iniciar() {
  // ícones dos botões
  const icones = { arquivos: 'arquivos', extensoes: 'extensoes', ajuda: 'ajuda', config: 'config' };
  for (const b of $$('#atividades .atv')) b.innerHTML = icone(icones[b.dataset.painel], 22);
  const botoes = {
    '#btn-conectar': ['bluetooth', 22], '#btn-rodar': ['rodar', 26], '#btn-parar': ['parar', 22], '#btn-baixar': ['baixar', 19], '#btn-repl': ['repl', 19],
    '#arq-novo': ['mais', 17], '#arq-abrir': ['abrir', 17], '#arq-importar': ['importar', 17], '#arq-zip': ['zip', 17],
    '#ext-nova': ['mais', 17], '#ext-instalar': ['importar', 17], '#term-copiar': ['copiar', 15], '#term-salvar': ['salvar', 15], '#term-limpar': ['limpar', 15],
  };
  for (const [sel, [nome, t]] of Object.entries(botoes)) $(sel).innerHTML = icone(nome, t);
  $('#btn-baixar').append(el('span', { class: 'rotulo' }, 'Salvar no hub'));
  for (let i = 0; i < 20; i++) $('#slot').append(el('option', { value: String(i) }, String(i)));

  document.documentElement.dataset.tema = config.tema;
  terminal = criarTerminal($('#terminal'), {
    fonte: config.fonteTerminal, tema: config.tema,
    aoDigitar: (d) => {
      if (!hub.conectado) return;
      if (hub.sistema === 'pybricks') hub.enviarTexto(d).catch(() => {});
    },
    aoClicarErro: (arquivo, linha) => {
      const nome = arquivos.existe(arquivo) ? arquivo : ultimoRodado;
      if (nome && arquivos.existe(nome)) app.abrirArquivo(nome, linha);
    },
  });
  ligarHub();

  await arquivos.carregar(config.sistema === 'spike' ? MODELO_SPIKE : MODELO_PYBRICKS);
  arquivos.on('mudou', () => { desenharArquivos(app); editor?.desenharAbas(); atualizarRodape(); });
  arquivos.on('renomeado', (a, n) => editor.renomear(chaveArq(a), chaveArq(n)));
  arquivos.on('excluido', (n) => editor.descartar(chaveArq(n)));
  arquivos.on('recarregado', (n) => editor.recarregar(chaveArq(n)));

  editor = new Editor({
    container: $('#editor'), abasEl: $('#abas'), config,
    docs: {
      ler: (k) => (ehArq(k) ? arquivos.ler(k.slice(4)) : extensoes?.obter(k.slice(4))?.codigo ?? ''),
      linguagem: (k) => (ehArq(k) ? ({ py: 'python', json: 'json', md: 'markdown' }[k.split('.').pop()] || 'plaintext') : 'javascript'),
      info: (k) => {
        if (ehArq(k)) {
          const r = arquivos.obter(k.slice(4));
          return { titulo: k.slice(4), icone: r?.principal ? 'estrela' : null, iconeHtml: r?.principal ? null : iconeDeArquivo(k.slice(4)), pendente: r?.pendenteDisco, dica: r?.handle ? `${k.slice(4)} (ligado ao PC)` : k.slice(4) };
        }
        const tituloExt = (extensoes?.obter(k.slice(4))?.nome || 'extensão') + '.js';
        return { titulo: tituloExt, icone: 'extensoes', iconeHtml: iconeDeArquivo(tituloExt) };
      },
      salvar: (k, texto) => {
        if (ehArq(k)) { arquivos.atualizar(k.slice(4), texto); verificarSintaxe(); } else extensoes.atualizarCodigo(k.slice(4), texto);
        atualizarRodape();
        estrutura();
      },
    },
  });

  const estrutura = debounce(() => desenharEstrutura(app), 300);
  const verificarSintaxe = debounce(async () => {
    const nome = app.arquivoAtual();
    if (!config.verificarErros || !nome?.endsWith('.py') || !compiladorPronto()) return;
    try {
      await compilarArquivo(nome, editor.texto());
      editor.marcarErro(chaveArq(nome), 0, '', 'sintaxe');
    } catch (e) {
      if (e instanceof ErroCompilacao && arquivos.existe(e.arquivo)) editor.marcarErro(chaveArq(e.arquivo), e.linha, e.message, 'sintaxe');
    }
  }, 900);

  let monaco;
  try {
    monaco = await carregarMonaco();
  } catch (e) {
    $('#carregando').textContent = e.message || 'O editor não carregou. Conecte na internet e abra o app de novo.';
    return;
  }
  $('#carregando')?.remove();
  editor.iniciar(monaco);
  editor.aoTrocar = (chave) => {
    desenharArquivos(app); atualizarRodape(); desenharEstrutura(app); verificarSintaxe();
    localStorage.setItem('cyborg-ide:abas', JSON.stringify({ abas: editor.abas, ativa: chave }));
  };
  editor.instancia.onDidChangeCursorPosition((e) => { $('#st-cursor').textContent = `Linha ${e.position.lineNumber}, coluna ${e.position.column}`; });
  editor.instancia.addAction({ id: 'cyborg.rodar', label: 'Rodar o programa', run: () => rodar() });
  editor.instancia.addAction({ id: 'cyborg.parar', label: 'Parar o programa', run: () => parar() });
  editor.instancia.addAction({ id: 'cyborg.conectar', label: 'Conectar / desconectar o hub', run: () => conectar() });
  editor.instancia.addAction({ id: 'cyborg.salvar', label: 'Salvar no PC', run: () => salvarTecla() });

  // reabre as abas da última vez
  const salvo = JSON.parse(localStorage.getItem('cyborg-ide:abas') || 'null');
  const validas = (salvo?.abas || []).filter((k) => ehArq(k) && arquivos.existe(k.slice(4)));
  for (const k of validas) editor.abas.push(k);
  const abrir = validas.includes(salvo?.ativa) ? salvo.ativa : validas[0] || chaveArq(arquivos.principal() || arquivos.listar()[0].nome);
  editor.abrir(abrir);

  extensoes = new Extensoes({
    versao: VERSAO, editor, arquivos, hub, terminal, eventos,
    sistema: app.sistema, arquivoAtual: app.arquivoAtual, rodar, rodarCodigo, mostrarPainel, registrarPainel,
    iconesArquivo, redesenhar, mudarConfig, config: () => config,
  });
  extensoes.aoMudar = () => { if (!$('[data-painel="extensoes"].painel').hidden) desenharExtensoes(); };
  await extensoes.carregarTodas();

  aplicarConfig();
  desenharHub();
  desenharAjuda(app);
  ligarEventosDaTela();
  iniciarApp();
}

async function salvarTecla() {
  const k = editor.ativa;
  if (!k) return;
  if (ehArq(k)) return salvarNoPC(k.slice(4));
  await extensoes.gravar(extensoes.obter(k.slice(4)));
  await extensoes.recarregar(k.slice(4));
  const ext = extensoes.obter(k.slice(4));
  aviso(ext?.erro ? `A extensão deu erro: ${ext.erro}` : 'Extensão salva e recarregada.', ext?.erro ? 'erro' : 'ok', { ms: 3000 });
}

function ligarEventosDaTela() {
  for (const b of $$('#atividades .atv[data-painel]')) registrarPainel(b);
  for (const b of $$('[data-sistema]')) b.addEventListener('click', () => escolherSistema(b.dataset.sistema));
  $('#slot').addEventListener('change', (e) => mudarConfig({ slot: Number(e.target.value) }));
  $('#btn-conectar').addEventListener('click', conectar);
  $('#btn-rodar').addEventListener('click', () => rodar());
  $('#btn-parar').addEventListener('click', parar);
  $('#btn-baixar').addEventListener('click', () => rodar({ soBaixar: true }));
  $('#btn-repl').addEventListener('click', repl);

  $('#arq-novo').addEventListener('click', () => novoArquivo(app));
  $('#arq-abrir').addEventListener('click', async () => {
    if (!arquivos.temDisco) { $('#input-importar').click(); return; }
    try { const nomes = await arquivos.abrirDoPC(); if (nomes[0]) app.abrirArquivo(nomes[0]); } catch (e) { if (e.name !== 'AbortError') aviso(e.message, 'erro'); }
  });
  $('#arq-importar').addEventListener('click', () => $('#input-importar').click());
  $('#input-importar').addEventListener('change', async (e) => {
    const nomes = await arquivos.importar([...e.target.files]);
    e.target.value = '';
    if (nomes[0]) app.abrirArquivo(nomes[0]);
  });
  $('#arq-zip').addEventListener('click', () => arquivos.exportarTudo());
  $('#filtro-estrutura').addEventListener('input', () => desenharEstrutura(app));

  $('#ext-nova').addEventListener('click', async () => {
    const ext = await extensoes.nova();
    desenharExtensoes();
    editor.abrir('ext:' + ext.id);
    aviso('Extensão criada. Mude o código e aperte Ctrl+S para aplicar.', 'ok', { ms: 5000 });
  });
  $('#ext-instalar').addEventListener('click', () => $('#input-extensao').click());
  $('#input-extensao').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) { await extensoes.instalarArquivo(f); desenharExtensoes(); }
  });

  $('#term-limpar').addEventListener('click', () => terminal.limpar());
  $('#term-copiar').addEventListener('click', async () => { await navigator.clipboard.writeText(terminal.texto()); aviso('Terminal copiado.', 'ok', { ms: 1500 }); });
  $('#term-salvar').addEventListener('click', () => baixarArquivo('terminal.txt', terminal.texto()));

  // Atalhos que valem no app todo
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F5' && !e.ctrlKey) { e.preventDefault(); rodar(); }
    else if (e.key === 'F6') { e.preventDefault(); parar(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); salvarTecla(); }
  }, true);

  divisor($('#div-lateral'), { alvo: $('#lateral'), eixo: 'x', min: 170, max: () => innerWidth * 0.5, chave: 'cyborg-ide:largura-lateral', aoMudar: () => terminal.ajustar() });
  divisor($('#div-terminal'), { alvo: $('#terminal-area'), eixo: 'y', min: 80, max: () => innerHeight * 0.75, chave: 'cyborg-ide:altura-terminal', inverter: true, aoMudar: () => terminal.ajustar() });

  // Arrastar arquivos .py para dentro da janela
  const app0 = $('#app');
  app0.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); app0.classList.add('soltando'); } });
  app0.addEventListener('dragleave', (e) => { if (e.target === app0 || !app0.contains(e.relatedTarget)) app0.classList.remove('soltando'); });
  app0.addEventListener('drop', async (e) => {
    e.preventDefault();
    app0.classList.remove('soltando');
    const itens = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
    const handles = [];
    if (itens[0]?.getAsFileSystemHandle) for (const i of itens) { const h = await i.getAsFileSystemHandle(); if (h?.kind === 'file' && /\.(py|txt)$/i.test(h.name)) handles.push(h); }
    const nomes = handles.length ? await arquivos.abrirHandles(handles) : await arquivos.importar([...e.dataTransfer.files].filter((f) => /\.(py|txt)$/i.test(f.name)));
    if (nomes[0]) app.abrirArquivo(nomes[0]);
  });

  window.addEventListener('focus', () => conferirDisco());
  document.addEventListener('visibilitychange', () => { if (document.hidden) arquivos.gravarTudo(); });
  window.addEventListener('beforeunload', () => {
    const nome = app.arquivoAtual();
    if (nome) localStorage.setItem('cyborg-ide:emergencia', JSON.stringify({ nome, conteudo: editor.texto(), alterado: Date.now() }));
    arquivos.gravarTudo();
  });
}

// ---------- App instalável, funcionando sem internet ----------
function iniciarApp() {
  if ('serviceWorker' in navigator) {
    const primeiraVez = !navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      // guarda tudo o que a página já carregou (editor, terminal, compilador, letras)
      const urls = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith('http'));
      if (primeiraVez || Math.random() < 0.2) reg.active?.postMessage({ tipo: 'guardar', urls });
    }).catch(() => {});
  }
  navigator.storage?.persist?.();
  let pedidoInstalar = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoInstalar = e;
    $('#btn-instalar').hidden = false;
  });
  $('#btn-instalar').addEventListener('click', async () => {
    if (!pedidoInstalar) return;
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice;
    pedidoInstalar = null;
    $('#btn-instalar').hidden = true;
  });
  // Abrir arquivos .py com o app instalado ("Abrir com" no Windows)
  if ('launchQueue' in window) {
    window.launchQueue.setConsumer(async (params) => {
      if (!params.files?.length) return;
      const nomes = await arquivos.abrirHandles(params.files);
      if (nomes[0]) app.abrirArquivo(nomes[0]);
    });
  }
  // Mantém o servidor local ligado enquanto o app estiver aberto (no site não tem servidor)
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    const ping = () => fetch('api/ping', { cache: 'no-store' }).catch(() => {});
    ping();
    setInterval(ping, 60000);
  }
}

iniciar().catch((e) => {
  console.error(e);
  aviso('Erro ao abrir o app: ' + e.message, 'erro', { ms: 0 });
});
