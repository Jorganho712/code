// Compilador: transforma o código Python em .mpy (formato do Pybricks) usando o mpy-cross
// (projeto Pybricks, licença MIT). Também serve para achar erros de digitação no código.

export class ErroCompilacao extends Error {
  constructor(arquivo, linha, mensagem, textoCompleto) {
    super(mensagem);
    this.arquivo = arquivo;
    this.linha = linha;
    this.textoCompleto = textoCompleto;
  }
}

let fila = Promise.resolve();

export function compiladorPronto() {
  return typeof window.MpyCross === 'function';
}

// Compila um arquivo. Devolve { mpy } ou lança ErroCompilacao.
export function compilarArquivo(caminho, codigo) {
  const tarefa = fila.then(() => new Promise((resolve, reject) => {
    if (!compiladorPronto()) {
      reject(new Error('O compilador não carregou. Na primeira vez o app precisa de internet.'));
      return;
    }
    try {
      const p = window.MpyCross({
        arguments: [caminho],
        inputFileContents: codigo,
        callback: (status, mpy, out, err) => resolve({ status, mpy, out, err }),
      });
      p?.catch?.(reject);
    } catch (e) {
      reject(e);
    }
  })).then((r) => {
    if (r.status === 0 && r.mpy) return { mpy: r.mpy };
    const texto = (r.err || []).join('\n');
    const m = [...texto.matchAll(/File "([^"]+)", line (\d+)/g)].pop();
    const linhas = texto.trim().split('\n');
    const msg = linhas[linhas.length - 1] || 'Erro ao compilar';
    throw new ErroCompilacao(m ? m[1] : caminho, m ? Number(m[2]) : 1, traduzirErro(msg), texto);
  });
  fila = tarefa.catch(() => {});
  return tarefa;
}

export function traduzirErro(msg) {
  const trad = [
    [/^SyntaxError: invalid syntax/, 'SyntaxError: sintaxe inválida (confira parênteses, dois-pontos e vírgulas)'],
    [/^IndentationError: unexpected indent/, 'IndentationError: espaço a mais no começo da linha'],
    [/^IndentationError: unindent doesn't match any outer indent level/, 'IndentationError: os espaços no começo da linha não batem com as linhas de cima'],
    [/^IndentationError: expected an indented block/, 'IndentationError: faltou recuar (dar espaços) na linha depois do ":"'],
  ];
  for (const [re, t] of trad) if (re.test(msg)) return t;
  return msg;
}

// Acha os "import x" e "from x import y" do código.
export function acharImports(codigo) {
  const nomes = new Set();
  let dentroTexto = null;
  for (const linha of codigo.split('\n')) {
    const semComentario = dentroTexto ? '' : linha.replace(/#.*$/, '');
    for (const aspas of ['"""', "'''"]) {
      const n = linha.split(aspas).length - 1;
      if (n % 2 === 1) dentroTexto = dentroTexto === aspas ? null : dentroTexto || aspas;
    }
    if (!semComentario.trim()) continue;
    let m = semComentario.match(/^\s*import\s+(.+)$/);
    if (m) {
      for (const parte of m[1].split(',')) {
        const nome = parte.trim().split(/\s+/)[0];
        if (/^[A-Za-z_][\w.]*$/.test(nome)) nomes.add(nome);
      }
      continue;
    }
    m = semComentario.match(/^\s*from\s+([A-Za-z_][\w.]*)\s+import\s/);
    if (m) nomes.add(m[1]);
  }
  return [...nomes];
}

const u32 = (n) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };

// Compila o arquivo principal e os arquivos do projeto que ele importa.
// Resultado no formato de vários módulos do Pybricks: [tamanho][nome\0][mpy] para cada um.
export async function compilarProjeto(nomePrincipal, lerArquivo) {
  const fila = [{ modulo: '__main__', caminho: nomePrincipal, codigo: lerArquivo(nomePrincipal) }];
  const vistos = new Set(['__main__', nomePrincipal.replace(/\.py$/, '')]);
  const partes = [];
  const modulos = [];
  const enc = new TextEncoder();
  while (fila.length) {
    const m = fila.shift();
    const { mpy } = await compilarArquivo(m.caminho, m.codigo);
    partes.push(u32(mpy.length), enc.encode(m.modulo + '\0'), mpy);
    modulos.push(m.caminho);
    for (const nome of acharImports(m.codigo)) {
      if (vistos.has(nome)) continue;
      vistos.add(nome);
      const caminho = nome.replace(/\./g, '/') + '.py';
      const codigo = lerArquivo(caminho);
      if (codigo !== null && codigo !== undefined) fila.push({ modulo: nome, caminho, codigo });
    }
  }
  const total = partes.reduce((s, p) => s + p.length, 0);
  const programa = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { programa.set(p, pos); pos += p.length; }
  return { programa, modulos };
}

// Para o modo SPIKE: lista os imports que apontam para arquivos do projeto (não funcionam lá).
export function importsLocais(codigo, existe) {
  return acharImports(codigo).filter((n) => existe(n.replace(/\./g, '/') + '.py'));
}
