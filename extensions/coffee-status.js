// Coffee Status (TabzyRagu) — a mesma lógica, os mesmos textos e as mesmas imagens da
// extensão do VS Code. As imagens vêm da extensão instalada no seu VS Code.

const BASE = new URL('vscode/coffee/images/', document.baseURI).href;
const update = 'Java installation expired. Please install more coffee!';
const messages = [
  'Keep going! ',
  'Another one bites the dust!',
  'You can do it! -Coffee',
  'There is no life without water. Becasue water is needed to make coffee!',
  'Coffee is my favorite way to trick myself into doing stuff.',
  'Behind every successful person is a substantial amount of coffee.',
  'So many idea\'s, so latte time.',
  'Good idea\'s start with coffee.',
  'I turn coffee into code.',
];

export default {
  nome: 'Coffee Status',
  descricao: 'Fun coffee consumption counter',

  ativar(app) {
    let gcoffeeDrank = app.guardar.ler('gConsumed', 0);
    const gcoffeeCan = gcoffeeDrank;
    const info = (t) => { if (t !== undefined) app.ui.notificar(t, 'info'); };
    const timers = [];
    app.registrar(() => timers.forEach(clearTimeout));

    // Barra de status (direita, prioridade 100, cor #bb8)
    const coffeeStatus = app.ui.rodape({ lado: 'direita', prioridade: 100, cor: '#bb8', aoClicar: () => addCommand() });

    function updateStatusbarItem() {
      const n = gcoffeeDrank;
      if (n === 1) {
        coffeeStatus.texto('$(star) ' + n + ' coffee consumed!');
        info('Java installation processing...');
      } else if (n > 1 && n < 10) {
        coffeeStatus.texto('$(star) ' + n + ' coffee\'s consumed!');
      } else if (n >= 10) {
        coffeeStatus.texto('$(rocket) ' + n + ' coffee\'s consumed!');
      } else {
        coffeeStatus.texto('$(star) Need Coffee!');
      }
    }

    // A "árvore" do painel: um item só, "Consumed - N"
    let arvore = null;
    function refreshTreeView() {
      if (!arvore) return;
      arvore.innerHTML = '';
      const linha = document.createElement('div');
      linha.className = 'coffee-item';
      linha.title = 'Coffee\'s consumed';
      linha.textContent = 'Consumed - ' + gcoffeeDrank.toString();
      arvore.append(linha);
    }

    function randMessage() {
      return Math.floor((Math.random() * messages.length) + 1);
    }
    function coffeeTimer() {
      timers.push(setTimeout(() => info(update), 1200000));
    }
    function addCommand() {
      gcoffeeDrank++;
      coffeeTimer();
      const i = randMessage();
      app.guardar.salvar('gConsumed', gcoffeeDrank);
      updateStatusbarItem();
      refreshTreeView();
      info(messages[i]);
    }

    app.ui.estilo(`
      .coffee-arvore { font: 13px/22px "Segoe WPC", "Segoe UI", sans-serif; padding-top: 2px; }
      .coffee-item { height: 22px; padding-left: 20px; cursor: default; white-space: nowrap; }
      .coffee-item:hover { background: var(--hover); }
    `);

    const painel = app.ui.painel({
      id: 'coffeeView',
      titulo: 'Coffee Status',
      icone: `<span class="icone-mascara" style="--img:url('${BASE}coffeecup.png')"></span>`,
      cheio: true,
      botoes: [{ icone: `<img src="${BASE}refreshdark.svg" width="16" height="16" alt="">`, titulo: 'Refresh', aoClicar: () => refreshTreeView() }],
      criar(div) {
        arvore = document.createElement('div');
        arvore.className = 'coffee-arvore';
        div.append(arvore);
        // como no original, a primeira vez mostra o valor de quando a extensão ligou
        const linha = document.createElement('div');
        linha.className = 'coffee-item';
        linha.title = 'Coffee\'s consumed';
        linha.textContent = 'Consumed - ' + gcoffeeCan.toString();
        arvore.append(linha);
      },
    });

    // Comandos (F1), com os mesmos nomes
    app.ui.comando({ id: 'coffee.getCoffeeCount', nome: 'Get Coffee Count', executar: () => info(gcoffeeDrank + ' consumed.') });
    app.ui.comando({ id: 'coffee.addCoffeeCount', nome: 'Add Coffee to Count', executar: addCommand });
    app.ui.comando({
      id: 'coffee.coffeeReset', nome: 'Reset Coffee Counter',
      executar() {
        gcoffeeDrank = 0;
        app.guardar.salvar('gConsumed', gcoffeeDrank);
        updateStatusbarItem();
        info('Coffee count\'s has been reset.');
      },
    });
    app.ui.comando({ id: 'coffee.refresh', nome: 'Refresh', executar: () => refreshTreeView() });
    app.ui.comando({ id: 'coffee.coffeeUpdate', nome: 'updatecoffee', executar: () => info(update) });

    updateStatusbarItem();
    void painel;
  },
};
