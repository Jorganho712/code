// Cronômetro de 2:30 para treinar o round. Pode começar sozinho quando você aperta Rodar.

export default {
  nome: 'Cronômetro do round',
  descricao: 'Contagem de 2:30 que fica num canto da tela. Fica vermelha nos últimos 30 segundos.',

  ativar(app) {
    const TOTAL = app.guardar.ler('segundos', 150);
    let restante = TOTAL * 1000;
    let inicio = null;
    let timer = null;

    const caixa = document.createElement('div');
    caixa.style.cssText = 'position:fixed;right:18px;top:78px;z-index:30;display:none;gap:8px;align-items:center;padding:8px 10px 8px 14px;border-radius:12px;background:var(--superficie);border:1px solid var(--borda-forte);box-shadow:var(--sombra)';
    const visor = document.createElement('strong');
    visor.style.cssText = 'font:600 26px "JetBrains Mono",monospace;min-width:92px;text-align:center';
    const botao = (texto, fn) => { const b = document.createElement('button'); b.className = 'botao'; b.textContent = texto; b.onclick = fn; return b; };
    const bComecar = botao('Começar', () => (timer ? pausar() : comecar()));
    const auto = document.createElement('label');
    auto.style.cssText = 'font-size:12px;display:flex;gap:4px;align-items:center';
    const chkAuto = document.createElement('input');
    chkAuto.type = 'checkbox';
    chkAuto.checked = app.guardar.ler('auto', false);
    chkAuto.onchange = () => app.guardar.salvar('auto', chkAuto.checked);
    auto.append(chkAuto, 'com o Rodar');
    caixa.append(visor, bComecar, botao('Zerar', zerar), auto, botao('×', () => { caixa.style.display = 'none'; }));
    document.body.append(caixa);
    app.registrar(() => { clearInterval(timer); caixa.remove(); });

    function mostrar() {
      const ms = Math.max(0, restante - (inicio ? Date.now() - inicio : 0));
      const s = Math.ceil(ms / 1000);
      visor.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      visor.style.color = s <= 30 ? 'var(--vermelho)' : '';
      if (ms === 0 && timer) { pausar(); apito(); app.ui.aviso('Acabou o tempo!', 'erro'); }
    }
    function comecar() { inicio = Date.now(); timer = setInterval(mostrar, 200); bComecar.textContent = 'Pausar'; }
    function pausar() { if (inicio) restante -= Date.now() - inicio; inicio = null; clearInterval(timer); timer = null; bComecar.textContent = 'Continuar'; mostrar(); }
    function zerar() { clearInterval(timer); timer = null; inicio = null; restante = TOTAL * 1000; bComecar.textContent = 'Começar'; mostrar(); }
    function apito() {
      try {
        const ctx = new AudioContext();
        const o = ctx.createOscillator();
        o.frequency.value = 880;
        o.connect(ctx.destination);
        o.start();
        o.stop(ctx.currentTime + 0.6);
      } catch { /* sem som */ }
    }
    mostrar();

    app.ui.botao({ icone: 'cronometro', titulo: 'Cronômetro do round (2:30)', aoClicar: () => { caixa.style.display = caixa.style.display === 'none' ? 'flex' : 'none'; } });
    app.eventos.on('depoisDeRodar', () => {
      if (chkAuto.checked && !timer) { caixa.style.display = 'flex'; zerar(); comecar(); }
    });
  },
};
