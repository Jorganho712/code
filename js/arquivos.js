// Arquivos do projeto: ficam guardados no app e podem ser ligados a um arquivo do PC.

import { db } from './db.js';
import { emissor, baixarArquivo } from './util.js';

const lista = new Map(); // nome -> registro
const ev = emissor();
const pendentes = new Map(); // nome -> timeout de gravação

export const MODELO_PYBRICKS = `from pybricks.hubs import PrimeHub
from pybricks.pupdevices import Motor
from pybricks.parameters import Port, Direction
from pybricks.tools import wait

hub = PrimeHub()

print("Olá! Bateria:", hub.battery.voltage(), "mV")
`;

export const MODELO_SPIKE = `from hub import light_matrix
import runloop

async def main():
    print("Olá do hub SPIKE!")
    await light_matrix.write("Oi")

runloop.run(main())
`;

const temDisco = 'showOpenFilePicker' in window;

function registro(nome, conteudo, extra = {}) {
  const agora = Date.now();
  return { nome, conteudo, criado: agora, alterado: agora, principal: false, handle: null, discoModificado: 0, pendenteDisco: false, ...extra };
}

function gravar(r) {
  clearTimeout(pendentes.get(r.nome));
  pendentes.delete(r.nome);
  return db.guardar('arquivos', { ...r });
}

export const arquivos = {
  temDisco,
  on: ev.on,

  async carregar(modelo) {
    for (const r of await db.todos('arquivos')) lista.set(r.nome, r);
    if (lista.size === 0) await this.criar('main.py', modelo);
    // Cópia de emergência feita quando a janela fechou no meio de uma edição
    try {
      const emerg = JSON.parse(localStorage.getItem('cyborg-ide:emergencia') || 'null');
      if (emerg && lista.has(emerg.nome) && emerg.alterado > lista.get(emerg.nome).alterado) {
        await this.atualizar(emerg.nome, emerg.conteudo, true);
      }
    } catch { /* ignora */ }
    localStorage.removeItem('cyborg-ide:emergencia');
  },

  listar() {
    return [...lista.values()].sort((a, b) => (b.principal - a.principal) || a.nome.localeCompare(b.nome, 'pt-BR'));
  },
  obter: (nome) => lista.get(nome),
  existe: (nome) => lista.has(nome),
  ler: (nome) => lista.get(nome)?.conteudo ?? null,

  validarNome(nome, atual) {
    nome = (nome || '').trim();
    if (!nome) return { erro: 'Digite um nome.' };
    if (!/\.(py|txt|json|md)$/i.test(nome)) nome += '.py';
    if (/[\\/:*?"<>|]/.test(nome)) return { erro: 'O nome não pode ter \\ / : * ? " < > |' };
    if (nome !== atual && lista.has(nome)) return { erro: `Já existe um arquivo chamado ${nome}.` };
    return { nome };
  },

  nomeLivre(base) {
    if (!lista.has(base)) return base;
    const [, raiz, ext] = base.match(/^(.*?)(\.[^.]*)?$/);
    for (let i = 2; ; i++) if (!lista.has(`${raiz}_${i}${ext || ''}`)) return `${raiz}_${i}${ext || ''}`;
  },

  async criar(nome, conteudo = '', extra = {}) {
    const r = registro(nome, conteudo, extra);
    lista.set(nome, r);
    await gravar(r);
    ev.emit('mudou');
    return r;
  },

  // Chamado a cada tecla: grava no app com um pequeno atraso.
  atualizar(nome, conteudo, imediato = false) {
    const r = lista.get(nome);
    if (!r || r.conteudo === conteudo) return;
    r.conteudo = conteudo;
    r.alterado = Date.now();
    const eraPendente = r.pendenteDisco;
    if (r.handle) r.pendenteDisco = true;
    if (imediato) return gravar(r);
    clearTimeout(pendentes.get(nome));
    pendentes.set(nome, setTimeout(() => gravar(r), 400));
    if (!eraPendente && r.pendenteDisco) ev.emit('mudou');
  },

  // Grava já tudo o que estiver esperando (antes de fechar a janela).
  async gravarTudo() {
    for (const nome of [...pendentes.keys()]) await gravar(lista.get(nome));
  },

  async renomear(antigo, novo) {
    const r = lista.get(antigo);
    if (!r || antigo === novo) return;
    clearTimeout(pendentes.get(antigo));
    pendentes.delete(antigo);
    lista.delete(antigo);
    await db.apagar('arquivos', antigo);
    r.nome = novo;
    lista.set(novo, r);
    await gravar(r);
    ev.emit('renomeado', antigo, novo);
    ev.emit('mudou');
  },

  async excluir(nome) {
    clearTimeout(pendentes.get(nome));
    pendentes.delete(nome);
    lista.delete(nome);
    await db.apagar('arquivos', nome);
    ev.emit('excluido', nome);
    ev.emit('mudou');
  },

  async duplicar(nome) {
    const r = lista.get(nome);
    return this.criar(this.nomeLivre(nome), r.conteudo);
  },

  async definirPrincipal(nome) {
    for (const r of lista.values()) {
      const deve = r.nome === nome ? !r.principal : false;
      if (r.principal !== deve) { r.principal = deve; await gravar(r); }
    }
    ev.emit('mudou');
  },

  principal: () => [...lista.values()].find((r) => r.principal)?.nome || null,

  // ---------- Arquivos do PC ----------

  // Abre arquivos do PC e deixa ligados: "Salvar" grava de volta no mesmo arquivo.
  async abrirDoPC() {
    const handles = await window.showOpenFilePicker({
      multiple: true,
      types: [{ description: 'Código Python', accept: { 'text/x-python': ['.py'], 'text/plain': ['.txt'] } }],
    });
    return this.abrirHandles(handles);
  },

  // Recebe arquivos do PC (da janela de abrir, de arrastar ou do "Abrir com")
  async abrirHandles(handles) {
    const abertos = [];
    for (const h of handles) {
      const f = await h.getFile();
      const texto = await f.text();
      let nome = f.name;
      const existente = lista.get(nome);
      if (existente && !(existente.handle && (await existente.handle.isSameEntry(h)))) nome = this.nomeLivre(nome);
      if (lista.has(nome)) {
        const r = lista.get(nome);
        Object.assign(r, { conteudo: texto, handle: h, discoModificado: f.lastModified, pendenteDisco: false, alterado: Date.now() });
        await gravar(r);
        ev.emit('recarregado', nome);
      } else {
        await this.criar(nome, texto, { handle: h, discoModificado: f.lastModified });
      }
      abertos.push(nome);
    }
    ev.emit('mudou');
    return abertos;
  },

  // Importa arquivos (sem ligar ao PC) — usado pelo botão antigo e por arrastar e soltar.
  async importar(files) {
    const nomes = [];
    for (const f of files) {
      const nome = this.nomeLivre(f.name);
      await this.criar(nome, await f.text());
      nomes.push(nome);
    }
    return nomes;
  },

  async permissao(r, pedir) {
    if (!r.handle) return false;
    const opts = { mode: 'readwrite' };
    if ((await r.handle.queryPermission(opts)) === 'granted') return true;
    if (!pedir) return false;
    return (await r.handle.requestPermission(opts)) === 'granted';
  },

  // Salva no PC. Se o arquivo do PC mudou por fora, devolve { conflito } em vez de sobrescrever.
  async salvarNoPC(nome, { forcar = false } = {}) {
    const r = lista.get(nome);
    if (!r) return { ok: false };
    if (!r.handle) {
      if (!temDisco) { baixarArquivo(nome, r.conteudo); return { ok: true, baixado: true }; }
      const h = await window.showSaveFilePicker({ suggestedName: nome, types: [{ description: 'Código Python', accept: { 'text/x-python': ['.py'] } }] });
      r.handle = h;
      forcar = true;
    }
    if (!(await this.permissao(r, true))) return { ok: false, semPermissao: true };
    if (!forcar && r.discoModificado) {
      const f = await r.handle.getFile();
      if (f.lastModified !== r.discoModificado) {
        const textoDisco = await f.text();
        if (textoDisco !== r.conteudo) return { ok: false, conflito: true, textoDisco };
      }
    }
    const w = await r.handle.createWritable();
    await w.write(r.conteudo);
    await w.close();
    r.discoModificado = (await r.handle.getFile()).lastModified;
    r.pendenteDisco = false;
    await gravar(r);
    ev.emit('mudou');
    return { ok: true };
  },

  // Confere se o arquivo do PC foi mudado por outro programa.
  async verificarDisco(nome) {
    const r = lista.get(nome);
    if (!r?.handle || !(await this.permissao(r, false))) return { ok: true };
    let f;
    try { f = await r.handle.getFile(); } catch { return { ok: true, sumiu: true }; }
    if (f.lastModified === r.discoModificado) return { ok: true };
    const textoDisco = await f.text();
    if (textoDisco === r.conteudo) { r.discoModificado = f.lastModified; r.pendenteDisco = false; await gravar(r); ev.emit('mudou'); return { ok: true }; }
    if (!r.pendenteDisco) { await this.usarVersaoDoDisco(nome, textoDisco, f.lastModified); return { ok: true, recarregado: true }; }
    return { ok: false, conflito: true, textoDisco };
  },

  async usarVersaoDoDisco(nome, texto, modificado) {
    const r = lista.get(nome);
    if (modificado === undefined) {
      const f = await r.handle.getFile();
      texto = await f.text();
      modificado = f.lastModified;
    }
    Object.assign(r, { conteudo: texto, discoModificado: modificado, pendenteDisco: false, alterado: Date.now() });
    await gravar(r);
    ev.emit('recarregado', nome);
    ev.emit('mudou');
  },

  async desligarDoPC(nome) {
    const r = lista.get(nome);
    Object.assign(r, { handle: null, discoModificado: 0, pendenteDisco: false });
    await gravar(r);
    ev.emit('mudou');
  },

  exportar(nome) { baixarArquivo(nome, lista.get(nome).conteudo, 'text/x-python'); },

  exportarTudo() {
    const zip = criarZip(this.listar().map((r) => ({ nome: r.nome, dados: new TextEncoder().encode(r.conteudo) })));
    baixarArquivo('cyborg-projeto.zip', new Blob([zip], { type: 'application/zip' }));
  },
};

// ---------- ZIP simples (sem compressão) ----------
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(dados, semente = 0) {
  let c = ~semente >>> 0;
  for (let i = 0; i < dados.length; i++) c = TABELA_CRC[(c ^ dados[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

function criarZip(itens) {
  const partes = [];
  const central = [];
  let pos = 0;
  const enc = new TextEncoder();
  for (const { nome, dados } of itens) {
    const n = enc.encode(nome);
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true); local.setUint32(18, dados.length, true); local.setUint32(22, dados.length, true);
    local.setUint16(26, n.length, true);
    partes.push(new Uint8Array(local.buffer), n, dados);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true);
    c.setUint16(28, n.length, true); c.setUint32(42, pos, true);
    central.push(new Uint8Array(c.buffer), n);
    pos += 30 + n.length + dados.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, itens.length, true); fim.setUint16(10, itens.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)]);
}
