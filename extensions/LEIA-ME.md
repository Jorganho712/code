# Como fazer extensões para o PyBorg Code

Uma extensão é um arquivo `.js` que acrescenta coisas ao app, como botões, painéis, atalhos, sugestões ou ações quando o programa roda.

Há três jeitos de colocar uma extensão:

1. **Criar dentro do app**: painel Extensões → botão **+**. O código abre no editor. Mude o que quiser e aperte **Ctrl+S** para aplicar.
2. **Instalar um arquivo**: painel Extensões → botão de importar → escolha o `.js`.
3. **Colocar na pasta**: salve o arquivo `.js` nesta pasta (`cyborg_ide/extensions`). Ele aparece quando o app abrir de novo, ou depois de clicar em Recarregar.

Para desligar uma extensão, use a chavinha dela no painel Extensões.

## O modelo

```js
export default {
  nome: 'Minha extensão',
  descricao: 'O que ela faz.',

  ativar(app) {
    // roda quando a extensão liga
    app.ui.botao({ icone: '★', titulo: 'Olá', aoClicar: () => app.terminal.escreverLinha('Olá!') });
  },

  desativar(app) {
    // opcional: botões, painéis, comandos e eventos já são removidos sozinhos
  },
};
```

## Tudo o que o `app` tem

### Editor
| Comando | O que faz |
|---|---|
| `app.editor.texto()` | O código do arquivo aberto |
| `app.editor.definirTexto(t)` | Troca o código todo (dá para desfazer com Ctrl+Z) |
| `app.editor.inserir(t)` | Escreve onde está o cursor |
| `app.editor.inserirSnippet(t)` | Escreve com campos `${1:valor}` para preencher |
| `app.editor.selecao()` | O texto selecionado |
| `app.editor.irParaLinha(n)` | Vai até a linha |
| `app.editor.arquivoAtual()` | O nome do arquivo aberto |
| `app.editor.aoMudar(fn)` | Chama `fn(texto)` a cada mudança |
| `app.editor.monaco` / `app.editor.instancia` | O editor Monaco completo, para quem quer ir além |

### Arquivos
`app.arquivos.listar()`, `ler(nome)`, `salvar(nome, texto)` (cria o arquivo se não existir) e `abrir(nome, linha)`.

### Hub
| Comando | O que faz |
|---|---|
| `app.hub.conectado()`, `nome()`, `rodando()` | Como o hub está |
| `app.hub.sistema()` | `'pybricks'` ou `'spike'` (ou `null` sem hub) |
| `app.hub.rodar()`, `baixar()`, `parar()` | O mesmo que os botões |
| `app.hub.rodarCodigo(codigo)` | Roda um código qualquer sem criar arquivo |
| `app.hub.enviar(texto)` | Manda texto para o `input()` do programa (só no Pybricks) |
| `app.hub.enviarDados(bytes)` | Manda bytes (Pybricks: app data; SPIKE: túnel) |
| `app.hub.aoReceber(fn)` | Chama `fn(texto)` com tudo o que o hub escreve |
| `app.hub.aoMudarEstado(fn)` | `'desconectado'`, `'conectando'` ou `'conectado'` |
| `app.hub.aoMudarStatus(fn)` | `{ rodando, bateriaFraca, bateria }` |
| `app.hub.aoLerSensores(fn)` | Só SPIKE: motores, sensores e bateria a cada segundo |

### Terminal
`app.terminal.escrever(t)`, `escreverLinha(t)`, `limpar()` e `texto()`.

### Tela
| Comando | O que faz |
|---|---|
| `app.ui.botao({ icone, titulo, texto, aoClicar })` | Botão na barra de cima |
| `app.ui.painel({ id, titulo, icone, criar(div) })` | Painel novo na lateral, com ícone na barra da esquerda |
| `app.ui.comando({ nome, atalho, executar })` | Comando no F1, com atalho opcional (ex.: `'ctrl+shift+m'`) |
| `app.ui.rodape({ texto, titulo, aoClicar })` | Item no rodapé; devolve `{ texto(t), titulo(t) }` |
| `app.ui.estilo(css)` | Coloca CSS extra no app (ex.: mudar as cores `--fundo`, `--amarelo`) |
| `app.ui.temaEditor(nome, tema)` + `app.editor.usarTema(nome)` | Cria e usa um tema de cores do editor (`null` volta ao normal) |
| `app.ui.iconeArquivo(fn)` | `fn(nomeDoArquivo)` devolve um `<svg>` para mostrar na lista e nas abas |
| `app.terminal.cores({ background, foreground, ... })` | Muda as cores do terminal (`null` volta ao normal) |
| `app.ui.aviso(texto, tipo)` | Aviso no canto; o tipo pode ser `'info'`, `'ok'` ou `'erro'` |
| `await app.ui.confirmar(texto)` / `await app.ui.perguntar(texto, valor)` | Perguntas simples |

Os ícones prontos são: `rodar`, `parar`, `baixar`, `salvar`, `estrela`, `cronometro`, `grafico`, `config`, `ajuda`, `lixo`, `lapis`, `copiar`, `link` e `recarregar`. Também dá para usar um emoji ou um texto `<svg>`.

### Sugestões
```js
app.snippets.adicionar([
  { nome: 'andar', codigo: 'drive_cm(${1:30}, ${2:400})', descricao: 'Anda reto' },
]);
```

### Eventos
```js
app.eventos.on('antesDeRodar', async (ctx) => {
  // ctx.arquivo, ctx.sistema, ctx.codigo (pode mudar!), ctx.cancelar('motivo')
  ctx.codigo = 'VERSAO = "' + new Date().toLocaleString() + '"\n' + ctx.codigo;
});
app.eventos.on('depoisDeRodar', (ctx) => {});
app.eventos.on('saida', (texto) => {});
app.eventos.on('conectado', ({ nome, sistema }) => {});
app.eventos.on('desconectado', () => {});
```

### Guardar dados da extensão
`app.guardar.salvar('chave', valor)` e `app.guardar.ler('chave', padrao)`. Os dados continuam lá depois de fechar o app.

### Outros
- `app.sistema()` diz o sistema escolhido no alto do app.
- `app.registrar(coisa)` faz o app desligar `coisa` junto com a extensão. A `coisa` pode ser um objeto com `.dispose()` ou uma função.

## Dicas
- Se der erro, o painel Extensões mostra a mensagem. O F12 abre o console do navegador, com mais detalhes.
- Para usar bibliotecas, importe por endereço completo, por exemplo `import confetti from 'https://esm.sh/canvas-confetti'`.
- Os exemplos desta pasta (`autocompletar.js`, `atalhos-cyborg.js`, `cronometro-fll.js` e `grafico.js`) são bons para copiar.
