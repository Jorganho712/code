// Hub: conecta por Bluetooth e escolhe sozinho o protocolo certo (Pybricks ou SPIKE original).

import { emissor } from './util.js';
import { ProtocoloPybricks, SERVICO_PYBRICKS } from './hub-pybricks.js';
import { ProtocoloSpike, SERVICO_SPIKE } from './hub-spike.js';

export const NOME_SISTEMA = { pybricks: 'Pybricks', spike: 'SPIKE (LEGO)' };

export class Hub {
  constructor() {
    const ev = emissor();
    this.on = ev.on;
    this.emit = ev.emit;
    this.estado = 'desconectado'; // desconectado | conectando | conectado
    this.device = null;
    this.proto = null;
    this.reconectarSozinho = true;
    this.saindo = false;
    this.aoCair = this.aoCair.bind(this);
  }

  get conectado() { return this.estado === 'conectado'; }
  get sistema() { return this.proto?.sistema || null; }
  get nome() { return this.device?.name || 'Hub'; }
  get rodando() { return Boolean(this.proto?.rodando); }
  get detalhe() { return this.proto?.detalhe || ''; }

  mudarEstado(e) {
    this.estado = e;
    this.emit('estado', e);
  }

  async conectar() {
    if (!navigator.bluetooth) throw new Error('Este navegador não tem Bluetooth. Abra o app pelo Edge ou pelo Chrome.');
    if (navigator.bluetooth.getAvailability && !(await navigator.bluetooth.getAvailability())) {
      throw new Error('O Bluetooth do computador está desligado (ou o computador não tem Bluetooth).');
    }
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICO_PYBRICKS] }, { services: [SERVICO_SPIKE] }],
        optionalServices: [SERVICO_PYBRICKS, SERVICO_SPIKE, 'device_information'],
      });
    } catch (e) {
      if (e.name === 'NotFoundError') return false; // a pessoa fechou a janela de escolha
      throw e;
    }
    await this.conectarAparelho(device);
    return true;
  }

  async conectarAparelho(device) {
    if (this.device && this.device !== device) this.device.removeEventListener('gattserverdisconnected', this.aoCair);
    this.device = device;
    device.removeEventListener('gattserverdisconnected', this.aoCair);
    device.addEventListener('gattserverdisconnected', this.aoCair);
    this.saindo = false;
    this.mudarEstado('conectando');
    try {
      const server = await device.gatt.connect();
      const servicos = await server.getPrimaryServices().catch(() => []);
      const uuids = servicos.map((s) => s.uuid);
      let proto;
      if (uuids.includes(SERVICO_PYBRICKS)) proto = new ProtocoloPybricks((n, d) => this.emit(n, d));
      else if (uuids.includes(SERVICO_SPIKE)) proto = new ProtocoloSpike((n, d) => this.emit(n, d));
      else {
        // Alguns Windows não listam tudo: tenta os dois
        try { await server.getPrimaryService(SERVICO_PYBRICKS); proto = new ProtocoloPybricks((n, d) => this.emit(n, d)); }
        catch { proto = new ProtocoloSpike((n, d) => this.emit(n, d)); }
      }
      this.proto = proto;
      await proto.iniciar(server);
      this.mudarEstado('conectado');
    } catch (e) {
      this.saindo = true;
      try { device.gatt.disconnect(); } catch { /* já caiu */ }
      this.proto = null;
      this.mudarEstado('desconectado');
      throw e;
    }
  }

  async desconectar() {
    this.saindo = true;
    try { this.device?.gatt.disconnect(); } catch { /* já caiu */ }
    this.aoCair();
  }

  async aoCair() {
    if (this.estado === 'desconectado' && !this.proto) return;
    // O hub avisa antes de desligar (Pybricks): aí não adianta tentar reconectar
    const desligou = Boolean(this.proto?.desligando);
    const bateria = Boolean(this.proto?.bateriaCritica || this.proto?.bateriaFraca);
    this.proto?.encerrar();
    this.proto = null;
    this.mudarEstado('desconectado');
    if (this.saindo) return;
    if (desligou) {
      this.emit('desligou', { bateria });
      return;
    }
    if (this.reconectarSozinho && this.device) {
      this.emit('aviso', 'A conexão caiu. Tentando reconectar…');
      for (let i = 0; i < 3; i++) {
        await new Promise((r) => setTimeout(r, 1000 + i * 1500));
        if (this.estado !== 'desconectado' || this.saindo) return;
        try { await this.conectarAparelho(this.device); this.emit('aviso', 'Reconectado!'); return; } catch { /* tenta de novo */ }
      }
      this.emit('aviso', 'Não consegui reconectar. Se a luz do hub apagou, ele desligou: ligue no botão do meio e clique no Bluetooth.');
    }
  }

  exigir() {
    if (!this.conectado || !this.proto) throw new Error('Conecte o hub primeiro (botão do Bluetooth).');
    return this.proto;
  }

  parar() { return this.exigir().parar(); }
  repl() { return this.exigir().repl(); }
  enviarTexto(t) { return this.exigir().enviarTexto(t); }
  enviarDados(b) { return this.exigir().enviarDados(b); }
  baixar(programa, opcoes) { return this.exigir().baixar(programa, opcoes); }
}
