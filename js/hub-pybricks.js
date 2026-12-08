// Conversa por Bluetooth com hubs que usam o firmware Pybricks (protocolo Pybricks v1.2+).

export const SERVICO_PYBRICKS = 'c5f50001-8280-46da-89f4-6d8051e4aeef';
const CARAC_CONTROLE = 'c5f50002-8280-46da-89f4-6d8051e4aeef';
const CARAC_CAPACIDADES = 'c5f50003-8280-46da-89f4-6d8051e4aeef';

const CMD = { PARAR: 0x00, INICIAR: 0x01, REPL: 0x02, META: 0x03, RAM: 0x04, STDIN: 0x06, APPDATA: 0x07 };
const EVT = { STATUS: 0x00, STDOUT: 0x01, APPDATA: 0x02 };
export const FLAG = { BATERIA_FRACA: 1 << 0, BATERIA_CRITICA: 1 << 1, RODANDO: 1 << 6, DESLIGANDO: 1 << 7 };

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

export class ProtocoloPybricks {
  constructor(aviso) {
    this.aviso = aviso; // função(evento, dados) para o Hub
    this.sistema = 'pybricks';
    this.controle = null;
    this.caps = null;
    this.flags = 0;
    this.fila = Promise.resolve();
    this.decodificador = new TextDecoder();
    this.aoNotificar = this.aoNotificar.bind(this);
  }

  async iniciar(server) {
    try {
      const info = await server.getPrimaryService('device_information');
      const ler = async (c) => new TextDecoder().decode(await (await info.getCharacteristic(c)).readValue());
      this.firmware = await ler('firmware_revision_string').catch(() => '');
      this.protocolo = await ler('software_revision_string').catch(() => '');
    } catch { /* sem informações do aparelho */ }
    const svc = await server.getPrimaryService(SERVICO_PYBRICKS);
    this.controle = await svc.getCharacteristic(CARAC_CONTROLE);
    let caps;
    try {
      caps = await (await svc.getCharacteristic(CARAC_CAPACIDADES)).readValue();
    } catch {
      throw new Error('O firmware Pybricks deste hub é muito antigo. Atualize o firmware (v3.2 ou mais nova).');
    }
    this.caps = { maxEscrita: caps.getUint16(0, true), flags: caps.getUint32(2, true), maxPrograma: caps.getUint32(6, true) };
    this.controle.addEventListener('characteristicvaluechanged', this.aoNotificar);
    await this.controle.startNotifications();
    this.decodificador = new TextDecoder();
  }

  encerrar() {
    this.controle?.removeEventListener('characteristicvaluechanged', this.aoNotificar);
    this.controle = null;
    this.flags = 0;
  }

  get rodando() { return Boolean(this.flags & FLAG.RODANDO); }
  get bateriaFraca() { return Boolean(this.flags & (FLAG.BATERIA_FRACA | FLAG.BATERIA_CRITICA)); }
  get bateriaCritica() { return Boolean(this.flags & FLAG.BATERIA_CRITICA); }
  get desligando() { return Boolean(this.flags & FLAG.DESLIGANDO); }
  get detalhe() { return this.firmware ? `Pybricks ${this.firmware}` : 'Pybricks'; }

  aoNotificar(e) { this.receber(new Uint8Array(e.target.value.buffer)); }

  // Separado para poder testar sem hub
  receber(b) {
    if (b[0] === EVT.STATUS && b.length >= 5) {
      const flags = new DataView(b.buffer, b.byteOffset).getUint32(1, true);
      const antes = this.flags;
      this.flags = flags;
      this.aviso('status', { rodando: this.rodando, bateriaFraca: this.bateriaFraca, bateriaCritica: this.bateriaCritica, desligando: this.desligando, mudou: antes !== flags });
    } else if (b[0] === EVT.STDOUT) {
      this.aviso('saida', this.decodificador.decode(b.subarray(1), { stream: true }));
    } else if (b[0] === EVT.APPDATA) {
      this.aviso('appdata', b.subarray(1));
    }
  }

  escrever(bytes) {
    const p = this.fila.then(async () => {
      if (!this.controle) throw new Error('O hub está desconectado.');
      await this.controle.writeValueWithResponse(bytes);
    });
    this.fila = p.catch(() => {});
    return p;
  }

  parar() { return this.escrever(Uint8Array.of(CMD.PARAR)); }
  iniciarPrograma() { return this.escrever(Uint8Array.of(CMD.INICIAR)); }
  repl() { return this.escrever(Uint8Array.of(CMD.REPL)); }

  async enviarTexto(texto) {
    const bytes = new TextEncoder().encode(texto);
    const tam = Math.max(1, (this.caps?.maxEscrita || 20) - 1);
    for (let i = 0; i < bytes.length; i += tam) {
      const pedaco = bytes.subarray(i, i + tam);
      const pacote = new Uint8Array(pedaco.length + 1);
      pacote[0] = CMD.STDIN;
      pacote.set(pedaco, 1);
      await this.escrever(pacote);
    }
  }

  enviarDados(bytes) {
    const pacote = new Uint8Array(bytes.length + 1);
    pacote[0] = CMD.APPDATA;
    pacote.set(bytes, 1);
    return this.escrever(pacote);
  }

  meta(tamanho) {
    const b = new Uint8Array(5);
    b[0] = CMD.META;
    new DataView(b.buffer).setUint32(1, tamanho, true);
    return this.escrever(b);
  }

  // programa = bytes já compilados (vários módulos .mpy)
  async baixar(programa, { rodar = true, aoProgresso } = {}) {
    if (!this.caps) throw new Error('O hub não está pronto.');
    if (programa.length > this.caps.maxPrograma) {
      throw new Error(`O programa ficou grande demais para o hub (${programa.length} bytes; o máximo é ${this.caps.maxPrograma}).`);
    }
    if (this.rodando) {
      await this.parar();
      for (let i = 0; i < 25 && this.rodando; i++) await esperar(100);
    }
    try {
      await this.meta(0);
    } catch {
      await esperar(300);
      await this.meta(0);
    }
    const tam = this.caps.maxEscrita - 5;
    for (let pos = 0; pos < programa.length; pos += tam) {
      const pedaco = programa.subarray(pos, pos + tam);
      const pacote = new Uint8Array(5 + pedaco.length);
      pacote[0] = CMD.RAM;
      new DataView(pacote.buffer).setUint32(1, pos, true);
      pacote.set(pedaco, 5);
      await this.escrever(pacote);
      aoProgresso?.((pos + pedaco.length) / programa.length);
    }
    await this.meta(programa.length);
    if (rodar) await this.iniciarPrograma();
  }
}
