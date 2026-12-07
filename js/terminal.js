// Terminal: mostra o que o hub escreve (print) e manda o que você digita para o hub.

const CORES = {
  escuro: { background: '#080d14', foreground: '#dcebf2', cursor: '#6fd6ec', selectionBackground: '#1c3a52', black: '#080d14', red: '#ff5a62', green: '#4fd1a5', yellow: '#f5c400', blue: '#5fb0ff', magenta: '#d38cff', cyan: '#53d3e8', white: '#dbe4ee', brightBlack: '#6f8396' },
  claro: { background: '#f7f9fb', foreground: '#1b2733', cursor: '#0d7fa0', selectionBackground: '#cfe0f2', black: '#1b2733', red: '#c8362b', green: '#13845f', yellow: '#8a6500', blue: '#1f6fc4', magenta: '#8b3fc7', cyan: '#0e7f93', white: '#5b6d80', brightBlack: '#7d8d9c' },
};

export function criarTerminal(container, { aoDigitar, aoClicarErro, fonte = 13, tema = 'escuro' }) {
  if (!window.Terminal) {
    container.textContent = 'O terminal não carregou (precisa de internet na primeira vez).';
    const nada = () => {};
    return { escrever: nada, escreverLinha: nada, info: nada, erro: nada, limpar: nada, texto: () => '', focar: nada, tema: nada, fonte: nada, ajustar: nada };
  }
  const term = new window.Terminal({
    fontFamily: '"JetBrains Mono", Consolas, monospace',
    fontSize: fonte,
    cursorBlink: true,
    convertEol: true,
    scrollback: 5000,
    theme: CORES[tema],
  });
  const FitCtor = window.FitAddon?.FitAddon || window.FitAddon;
  const fit = new FitCtor();
  term.loadAddon(fit);
  term.open(container);
  const ajustar = () => { try { if (container.offsetHeight > 0) fit.fit(); } catch { /* invisível */ } };
  new ResizeObserver(ajustar).observe(container);
  setTimeout(ajustar, 50);

  term.onData((d) => aoDigitar(d));

  // Linhas de erro como  File "main.py", line 12  viram links que abrem o arquivo na linha.
  term.registerLinkProvider({
    provideLinks(y, callback) {
      const linha = term.buffer.active.getLine(y - 1)?.translateToString(true) || '';
      const links = [];
      for (const m of linha.matchAll(/File "([^"]+)", line (\d+)/g)) {
        const arquivo = m[1];
        const numero = Number(m[2]);
        links.push({
          range: { start: { x: m.index + 1, y }, end: { x: m.index + m[0].length, y } },
          text: m[0],
          activate: () => aoClicarErro(arquivo, numero),
        });
      }
      callback(links.length ? links : undefined);
    },
  });

  return {
    xterm: term,
    escrever: (t) => term.write(t),
    escreverLinha: (t = '') => term.write(t + '\r\n'),
    info: (t) => term.write(`\x1b[90m${t}\x1b[0m\r\n`),
    erro: (t) => term.write(`\x1b[31m${t.replace(/\n/g, '\r\n')}\x1b[0m\r\n`),
    limpar: () => term.clear(),
    texto() {
      const b = term.buffer.active;
      const linhas = [];
      for (let i = 0; i < b.length; i++) linhas.push(b.getLine(i)?.translateToString(true) ?? '');
      while (linhas.length && !linhas[linhas.length - 1]) linhas.pop();
      return linhas.join('\n');
    },
    focar: () => term.focus(),
    tema: (t) => { term.options.theme = CORES[t]; },
    fonte: (n) => { term.options.fontSize = n; ajustar(); },
    ajustar,
  };
}

// Lê a saída do hub linha por linha e avisa quando aparece um erro (Traceback).
export function leitorDeErros(aoErro) {
  let resto = '';
  let quadros = null;
  return (texto) => {
    resto += texto;
    const linhas = resto.split('\n');
    resto = linhas.pop();
    for (let l of linhas) {
      l = l.replace(/\r$/, '');
      if (/^Traceback \(most recent call last\):/.test(l)) { quadros = []; continue; }
      if (!quadros) continue;
      const m = l.match(/^\s+File "([^"]+)", line (\d+)/);
      if (m) { quadros.push({ arquivo: m[1], linha: Number(m[2]) }); continue; }
      if (l.trim()) { aoErro(quadros, l.trim()); quadros = null; }
    }
  };
}
