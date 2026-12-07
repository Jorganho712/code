// Gráfico ao vivo dos números que o hub escreve no terminal.
// No seu código, escreva linhas que começam com GRAF, por exemplo:
//     print("GRAF", "erro=", erro, "correcao=", correcao)     ou     print("GRAF erro=%.2f" % erro)
// Cada nome vira uma linha colorida no gráfico. Números sem nome viram v1, v2...

const CORES = ['#f5c400', '#4aa3ff', '#39c79a', '#ff6b5e', '#c084fc', '#f4a26a'];
const MAX = 400;

export default {
  nome: 'Gráfico de valores',
  descricao: 'Desenha um gráfico com as linhas "GRAF ..." que o seu programa escreve. Ótimo para ajustar KP e KI.',

  ativar(app) {
    const series = new Map();
    let pausado = false;
    let resto = '';
    let canvas;
    let legenda;

    app.ui.painel({
      id: 'grafico', titulo: 'Gráfico', icone: 'grafico',
      criar(div) {
        div.innerHTML = '<p style="font-size:13px;color:var(--texto-suave);margin:0 0 8px">Use <code>print("GRAF", "erro=", erro)</code> no seu código.</p>';
        const botoes = document.createElement('div');
        botoes.style.cssText = 'display:flex;gap:6px;margin-bottom:8px';
        const b = (t, fn) => { const x = document.createElement('button'); x.className = 'botao'; x.textContent = t; x.onclick = fn; botoes.append(x); return x; };
        b('Limpar', () => { series.clear(); desenhar(); });
        const bp = b('Pausar', () => { pausado = !pausado; bp.textContent = pausado ? 'Continuar' : 'Pausar'; });
        b('Copiar (CSV)', () => {
          const nomes = [...series.keys()];
          const n = Math.max(0, ...[...series.values()].map((s) => s.length));
          const linhas = [nomes.join(';')];
          for (let i = 0; i < n; i++) linhas.push(nomes.map((k) => String(series.get(k)[i] ?? '').replace('.', ',')).join(';'));
          navigator.clipboard.writeText(linhas.join('\n'));
          app.ui.aviso('Dados copiados. Cole numa planilha.', 'ok');
        });
        canvas = document.createElement('canvas');
        canvas.style.cssText = 'width:100%;height:260px;border:1px solid var(--borda);border-radius:8px;background:var(--editor)';
        legenda = document.createElement('div');
        legenda.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:8px;font-size:12.5px';
        div.append(botoes, canvas, legenda);
        new ResizeObserver(desenhar).observe(canvas);
      },
    });

    app.hub.aoReceber((texto) => {
      resto += texto;
      const linhas = resto.split('\n');
      resto = linhas.pop();
      let mudou = false;
      for (const l of linhas) {
        const m = l.match(/^\s*GRAF\b(.*)$/);
        if (!m || pausado) continue;
        let i = 0;
        const partes = m[1].replace(/=\s+/g, '=').trim().split(/[\s,;]+/).filter(Boolean);
        for (const p of partes) {
          const [nome, valor] = p.includes('=') ? p.split('=') : [`v${++i}`, p];
          const n = Number(valor);
          if (!Number.isFinite(n)) continue;
          if (!series.has(nome)) series.set(nome, []);
          const s = series.get(nome);
          s.push(n);
          if (s.length > MAX) s.shift();
          mudou = true;
        }
      }
      if (mudou) requestAnimationFrame(desenhar);
    });

    function desenhar() {
      if (!canvas || !canvas.offsetWidth) return;
      const dpr = devicePixelRatio || 1;
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      const g = canvas.getContext('2d');
      g.scale(dpr, dpr);
      const todos = [...series.values()].flat();
      legenda.innerHTML = '';
      if (!todos.length) { g.fillStyle = '#8ea3b8'; g.font = '13px sans-serif'; g.fillText('Esperando linhas GRAF…', 12, 24); return; }
      let min = Math.min(...todos);
      let max = Math.max(...todos);
      if (min === max) { min -= 1; max += 1; }
      const y = (v) => h - 18 - ((v - min) / (max - min)) * (h - 30);
      g.strokeStyle = 'rgba(142,163,184,.35)';
      g.fillStyle = '#8ea3b8';
      g.font = '11px sans-serif';
      for (const v of [min, (min + max) / 2, max]) {
        g.beginPath(); g.moveTo(0, y(v)); g.lineTo(w, y(v)); g.stroke();
        g.fillText(Number(v.toFixed(2)).toString(), 4, y(v) - 3);
      }
      if (min < 0 && max > 0) { g.strokeStyle = 'rgba(142,163,184,.8)'; g.beginPath(); g.moveTo(0, y(0)); g.lineTo(w, y(0)); g.stroke(); }
      let c = 0;
      for (const [nome, s] of series) {
        const cor = CORES[c++ % CORES.length];
        g.strokeStyle = cor;
        g.lineWidth = 2;
        g.beginPath();
        s.forEach((v, i) => { const x = (i / (MAX - 1)) * w; i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v)); });
        g.stroke();
        const item = document.createElement('span');
        item.innerHTML = `<b style="color:${cor}">■</b> ${nome}: ${s[s.length - 1]}`;
        legenda.append(item);
      }
    }
  },
};
