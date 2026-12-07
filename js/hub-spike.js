// Conversa por Bluetooth com hubs que usam o sistema original da LEGO (SPIKE App 3).
// Baseado na documentação pública da LEGO: https://lego.github.io/spike-prime-docs/

import { crc32 } from './arquivos.js';

export const SERVICO_SPIKE = '0000fd02-0000-1000-8000-00805f9b34fb';
const CARAC_RX = '0000fd02-0001-1000-8000-00805f9b34fb'; // o hub recebe aqui
const CARAC_TX = '0000fd02-0002-1000-8000-00805f9b34fb'; // o hub manda por aqui

const MSG = {
  INFO: 0x00, INFO_R: 0x01, UPLOAD: 0x0c, UPLOAD_R: 0x0d, PEDACO: 0x10, PEDACO_R: 0x11,
  FLUXO: 0x1e, FLUXO_R: 0x1f, FLUXO_N: 0x20, CONSOLE: 0x21, TUNEL: 0x32,
  NOTIF_PEDIDO: 0x28, NOTIF_R: 0x29, LIMPAR: 0x46, LIMPAR_R: 0x47, DISPOSITIVOS: 0x3c,
};

// ---------- Codificação COBS da LEGO ----------
const DELIM = 0x02, SEM_DELIM = 0xff, OFFSET = 2, MAX_BLOCO = 84, XOR = 3;

export function cobsCodificar(dados) {
  const saida = [];
  let indiceCodigo = 0, bloco = 0;
  const comecar = () => { indiceCodigo = saida.length; saida.push(SEM_DELIM); bloco = 1; };
  comecar();
  for (const byte of dados) {
    if (byte > DELIM) { saida.push(byte); bloco++; }
    if (byte <= DELIM || bloco > MAX_BLOCO) {
      if (byte <= DELIM) saida[indiceCodigo] = byte * MAX_BLOCO + bloco + OFFSET;
      comecar();
    }
  }
  saida[indiceCodigo] = bloco + OFFSET;
  return saida;
}

export function cobsDecodificar(dados) {
  const saida = [];
  const desfazer = (codigo) => {
    if (codigo === 0xff) return [null, MAX_BLOCO + 1];
    let valor = Math.floor((codigo - OFFSET) / MAX_BLOCO);
    let bloco = (codigo - OFFSET) % MAX_BLOCO;
    if (bloco === 0) { bloco = MAX_BLOCO; valor -= 1; }
    return [valor, bloco];
  };
  let [valor, bloco] = desfazer(dados[0]);
  for (let i = 1; i < dados.length; i++) {
    bloco--;
    if (bloco > 0) { saida.push(dados[i]); continue; }
    if (valor !== null) saida.push(valor);
    [valor, bloco] = desfazer(dados[i]);
  }
  return Uint8Array.from(saida);
}

export function empacotar(dados) {
  const c = cobsCodificar(dados).map((b) => b ^ XOR);
  c.push(DELIM);
  return Uint8Array.from(c);
}

export function desempacotar(quadro) {
  let ini = quadro[0] === 0x01 ? 1 : 0;
  const fim = quadro[quadro.length - 1] === DELIM ? quadro.length - 1 : quadro.length;
  return cobsDecodificar(Array.from(quadro.subarray(ini, fim), (b) => b ^ XOR));
}

// CRC32 como no exemplo da LEGO: completa com zeros até múltiplo de 4.
export function crcSpike(dados, semente = 0) {
  const resto = dados.length % 4;
  if (resto) { const d = new Uint8Array(dados.length + 4 - resto); d.set(dados); dados = d; }
  return crc32(dados, semente);
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export class ProtocoloSpike {
  constructor(aviso) {
    this.aviso = aviso;
    this.sistema = 'spike';
    this.rx = null;
    this.tx = null;
    this.info = null;
    this.rodandoAgora = false;
    this.bateria = null;
    this.espera = null; // { id, resolve, reject, timer }
    this.filaEnvio = Promise.resolve();
    this.bufBaixa = [];
    this.bufAlta = [];
    this.emAlta = false;
    this.aoNotificar = this.aoNotificar.bind(this);
  }

  async iniciar(server) {
    const svc = await server.getPrimaryService(SERVICO_SPIKE);
    this.rx = await svc.getCharacteristic(CARAC_RX);
    this.tx = await svc.getCharacteristic(CARAC_TX);
    this.tx.addEventListener('characteristicvaluechanged', this.aoNotificar);
    await this.tx.startNotifications();
    const r = await this.pedir(Uint8Array.of(MSG.INFO), MSG.INFO_R);
    const v = new DataView(r.buffer, r.byteOffset);
    this.info = {
      rpc: `${v.getUint8(1)}.${v.getUint8(2)}.${v.getUint16(3, true)}`,
      firmware: `${v.getUint8(5)}.${v.getUint8(6)}.${v.getUint16(7, true)}`,
      maxPacote: v.getUint16(9, true),
      maxMensagem: v.getUint16(11, true),
      maxPedaco: v.getUint16(13, true),
    };
    // Pede notícias do hub (bateria, sensores) a cada 1 segundo
    await this.pedir(Uint8Array.of(MSG.NOTIF_PEDIDO, 1000 & 0xff, 1000 >> 8), MSG.NOTIF_R).catch(() => {});
  }

  encerrar() {
    this.tx?.removeEventListener('characteristicvaluechanged', this.aoNotificar);
    this.rx = this.tx = null;
    this.rodandoAgora = false;
    if (this.espera) { clearTimeout(this.espera.timer); this.espera.reject(new Error('O hub desconectou.')); this.espera = null; }
  }

  get rodando() { return this.rodandoAgora; }
  get detalhe() { return this.info ? `SPIKE ${this.info.firmware}` : 'SPIKE'; }

  aoNotificar(e) { this.receber(new Uint8Array(e.target.value.buffer)); }

  // Junta os pedaços até achar o fim da mensagem (0x02). 0x01 começa mensagem urgente.
  receber(bytes) {
    for (const b of bytes) {
      if (b === 0x01) {
        if (this.emAlta) { this.bufAlta = []; this.bufBaixa = []; }
        this.emAlta = true;
        this.bufAlta = [];
      } else if (b === DELIM) {
        const buf = this.emAlta ? this.bufAlta : this.bufBaixa;
        if (buf.length) this.processar(desempacotar(Uint8Array.from([...buf, DELIM])));
        if (this.emAlta) { this.bufAlta = []; this.emAlta = false; } else this.bufBaixa = [];
      } else {
        (this.emAlta ? this.bufAlta : this.bufBaixa).push(b);
      }
    }
  }

  processar(m) {
    if (!m.length) return;
    const tipo = m[0];
    if (this.espera && tipo === this.espera.id) {
      const { resolve, timer } = this.espera;
      clearTimeout(timer);
      this.espera = null;
      resolve(m);
      return;
    }
    if (tipo === MSG.CONSOLE) {
      let fim = m.length;
      while (fim > 1 && m[fim - 1] === 0) fim--;
      this.aviso('saida', new TextDecoder().decode(m.subarray(1, fim)));
    } else if (tipo === MSG.FLUXO_N) {
      this.rodandoAgora = m[1] === 0x00; // 0 = começou, 1 = parou
      this.aviso('status', { rodando: this.rodandoAgora, mudou: true });
    } else if (tipo === MSG.DISPOSITIVOS) {
      this.lerDispositivos(m);
    } else if (tipo === MSG.TUNEL) {
      this.aviso('appdata', m.subarray(3));
    }
  }

  lerDispositivos(m) {
    const v = new DataView(m.buffer, m.byteOffset);
    const lista = [];
    let i = 3;
    const TAM = { 0x00: 2, 0x01: 21, 0x02: 26, 0x0a: 12, 0x0b: 4, 0x0c: 9, 0x0d: 4, 0x0e: 11 };
    while (i < m.length && TAM[m[i]]) {
      const t = m[i];
      if (t === 0x00) { this.bateria = m[i + 1]; lista.push({ tipo: 'bateria', porcentagem: m[i + 1] }); }
      else if (t === 0x01) lista.push({ tipo: 'imu', yaw: v.getInt16(i + 3, true), pitch: v.getInt16(i + 5, true), roll: v.getInt16(i + 7, true) });
      else if (t === 0x0a) lista.push({ tipo: 'motor', porta: 'ABCDEF'[m[i + 1]], posicaoAbsoluta: v.getInt16(i + 3, true), potencia: v.getInt16(i + 5, true), velocidade: v.getInt8(i + 7), posicao: v.getInt32(i + 8, true) });
      else if (t === 0x0b) lista.push({ tipo: 'forca', porta: 'ABCDEF'[m[i + 1]], valor: m[i + 2], pressionado: m[i + 3] === 1 });
      else if (t === 0x0c) lista.push({ tipo: 'cor', porta: 'ABCDEF'[m[i + 1]], cor: v.getInt8(i + 2), r: v.getUint16(i + 3, true), g: v.getUint16(i + 5, true), b: v.getUint16(i + 7, true) });
      else if (t === 0x0d) lista.push({ tipo: 'distancia', porta: 'ABCDEF'[m[i + 1]], mm: v.getInt16(i + 2, true) });
      i += TAM[t];
    }
    this.aviso('dispositivos', lista);
    if (this.bateria !== null) this.aviso('status', { rodando: this.rodandoAgora, bateria: this.bateria, mudou: false });
  }

  enviar(mensagem) {
    const quadro = empacotar(mensagem);
    const p = this.filaEnvio.then(async () => {
      if (!this.rx) throw new Error('O hub está desconectado.');
      const tam = this.info?.maxPacote || quadro.length;
      for (let i = 0; i < quadro.length; i += tam) await this.rx.writeValueWithoutResponse(quadro.subarray(i, i + tam));
    });
    this.filaEnvio = p.catch(() => {});
    return p;
  }

  // Manda uma mensagem e espera a resposta do tipo certo (um pedido por vez).
  pedir(mensagem, idResposta, ms = 5000) {
    const p = this.filaPedidos = (this.filaPedidos || Promise.resolve()).catch(() => {}).then(() => new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.espera = null; reject(new Error('O hub não respondeu a tempo.')); }, ms);
      this.espera = { id: idResposta, resolve, reject, timer };
      this.enviar(mensagem).catch((e) => { clearTimeout(timer); this.espera = null; reject(e); });
    }));
    return p;
  }

  static ok(r) { return r[1] === 0x00; }

  async parar() {
    await this.pedir(Uint8Array.of(MSG.FLUXO, 1, this.slot ?? 0), MSG.FLUXO_R);
  }

  async iniciarPrograma() {
    const r = await this.pedir(Uint8Array.of(MSG.FLUXO, 0, this.slot ?? 0), MSG.FLUXO_R);
    if (!ProtocoloSpike.ok(r)) throw new Error('O hub não aceitou começar o programa.');
  }

  repl() { throw new Error('O sistema SPIKE não tem terminal interativo (REPL).'); }
  enviarTexto() { throw new Error('No sistema SPIKE não dá para digitar no programa pelo terminal.'); }

  // programa = texto Python (o hub SPIKE compila sozinho)
  async baixar(codigo, { rodar = true, aoProgresso, slot = 0 } = {}) {
    if (!this.info) throw new Error('O hub não está pronto.');
    this.slot = slot;
    const dados = new TextEncoder().encode(codigo);
    if (this.rodandoAgora) { await this.parar().catch(() => {}); await esperar(200); }
    await this.pedir(Uint8Array.of(MSG.LIMPAR, slot), MSG.LIMPAR_R).catch(() => {}); // pode falhar se já estiver vazio
    const nome = new TextEncoder().encode('program.py');
    const ini = new Uint8Array(1 + nome.length + 1 + 1 + 4);
    ini[0] = MSG.UPLOAD;
    ini.set(nome, 1);
    ini[nome.length + 2] = slot;
    new DataView(ini.buffer).setUint32(nome.length + 3, crcSpike(dados), true);
    if (!ProtocoloSpike.ok(await this.pedir(ini, MSG.UPLOAD_R))) throw new Error('O hub não aceitou receber o programa.');
    let crc = 0;
    const tam = this.info.maxPedaco;
    for (let pos = 0; pos < dados.length; pos += tam) {
      const pedaco = dados.subarray(pos, pos + tam);
      crc = crcSpike(pedaco, crc);
      const msg = new Uint8Array(7 + pedaco.length);
      const v = new DataView(msg.buffer);
      msg[0] = MSG.PEDACO;
      v.setUint32(1, crc, true);
      v.setUint16(5, pedaco.length, true);
      msg.set(pedaco, 7);
      if (!ProtocoloSpike.ok(await this.pedir(msg, MSG.PEDACO_R))) throw new Error('Falhou ao enviar uma parte do programa.');
      aoProgresso?.((pos + pedaco.length) / dados.length);
    }
    if (rodar) await this.iniciarPrograma();
  }

  enviarDados(bytes) {
    const msg = new Uint8Array(3 + bytes.length);
    msg[0] = MSG.TUNEL;
    new DataView(msg.buffer).setUint16(1, bytes.length, true);
    msg.set(bytes, 3);
    return this.enviar(msg);
  }
}
