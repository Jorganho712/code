# PyBorg Code

Editor para programar o hub SPIKE Prime por Bluetooth. Ele funciona com o **Pybricks** e com o sistema **SPIKE** original da LEGO.

## Como abrir
1. Dê dois cliques em **`Abrir Cyborg IDE.bat`**. O app abre numa janela própria do Chrome (ou do Edge, se não tiver Chrome).
2. Na primeira vez precisa de internet, para baixar o editor e o compilador. Depois ele funciona sem internet.
3. Para ter o app no menu Iniciar, clique em **Instalar app** no alto da janela.
   - Se o botão não aparecer, use o menu ⋮ do navegador e escolha "Instalar PyBorg Code".

## Como usar
- **Pybricks / SPIKE** (no alto): escolha o sistema do hub. Ao conectar, o app descobre sozinho e troca se precisar.
- **Bluetooth**: conecta ou desconecta o hub. Antes, desconecte o hub de outros programas (VS Code, site do Pybricks, app SPIKE).
- **Rodar (F5)** envia o programa e roda. **Parar (F6)** para o programa.
- **Seta para baixo** só envia o programa, sem rodar. Aí ele começa pelo botão do hub.
- **Slot** (só no SPIKE): o espaço do hub, de 0 a 19, onde o programa fica guardado.
- **Terminal**: mostra os `print`. No Pybricks dá para digitar respostas para o `input()`, e o botão `>_` abre o REPL.
- Clique numa linha de erro (`File "...", line 12`) no terminal para ir direto até ela.

## Seus arquivos
- Tudo o que você digita fica guardado no app automaticamente.
- **Abrir do PC** (ícone de pasta) liga o arquivo do computador ao app. Depois disso, **Ctrl+S** grava nele.
  - Se outro programa mudar o arquivo, o app mostra as duas versões lado a lado e pergunta qual manter.
- Também dá para arrastar arquivos `.py` para dentro da janela.
- O botão do zip baixa todos os arquivos de uma vez (bom para backup).

## Extensões
O painel **Extensões** liga e desliga extensões. Ele também cria extensões novas dentro do app. O guia completo está em `extensions/LEIA-ME.md`.

## Se algo der errado
- **"Não consegui falar com o hub"**: desligue e ligue o hub e tente de novo.
- **A janela não abre**: confira se o Python está instalado. Depois rode `python servidor.py` nesta pasta para ver a mensagem de erro.
- O servidor desliga sozinho uns 5 minutos depois que você fecha o app.
