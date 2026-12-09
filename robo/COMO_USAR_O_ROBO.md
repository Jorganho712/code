# Como usar o robô sem o hub desligar

## A regra

O hub só desliga sozinho quando fica **3 minutos sem programa rodando e sem o computador conectado**.
Isso é do Pybricks (o sistema que está dentro do hub), não do nosso programa.

| Como o hub está | Desliga sozinho? |
|---|---|
| Com o programa rodando (aparece o número da missão no hub) | **Não** |
| Sem programa, mas com o computador conectado no Bluetooth | **Não** |
| Sem programa e sem o computador | **Sim, em 3 minutos** |

Fora isso, ele só desliga se alguém **segurar o botão do meio por 2 segundos** ou se a **bateria acabar**.

**Resumo: ligou o hub, comece o programa. Com o programa rodando, ele não desliga.**

## Jeito 1: com o computador (para testar ou mudar o programa)

1. Ligue o hub: toque no botão do meio.
2. Abra o Cyborthon no Chrome ou no Edge: https://jorganho712.github.io/code/
3. Clique no botão do **Bluetooth** e escolha o hub.
4. Abra o programa do robô e clique em **Rodar** (▶).
5. O hub mostra **OK** e depois o número **1**. Pronto: o programa está rodando.

Depois disso, pode desconectar ou fechar o computador: o programa continua rodando e o hub não desliga.

## Jeito 2: sem o computador (na mesa ou na competição)

Primeiro, uma vez só, grave o programa no hub:

1. Faça os passos 1, 2 e 3 do Jeito 1.
2. Abra o programa do robô e clique em **Salvar no hub**.
3. Desligue o hub **segurando o botão do meio** até a luz apagar. É isso que grava o programa de vez.
   Não tire a bateria para desligar: assim o programa não fica gravado.

Na hora de usar:

1. Toque no botão do meio: o hub liga.
2. Toque **de novo** no botão do meio: o programa começa (aparece **OK** e depois **1**).

Faça o passo 2 logo: hub ligado e sem programa desliga em 3 minutos.

## O menu de missões

| Botão | O que faz |
|---|---|
| Botão da direita | Próxima missão |
| Botão da esquerda | Missão anterior |
| Toque no botão do meio | Começa a missão |
| Toque no botão do meio **durante a missão** | Cancela: o robô para e volta para o menu |

No botão do meio, sempre um **toque rápido**. Segurar 2 segundos desliga o hub.

## As cores da luz

| Luz | Quer dizer |
|---|---|
| Azul | Menu: escolha a missão |
| Verde | Missão rodando |
| Laranja, com um X | Missão cancelada |
| Vermelha enquanto você aperta | **Solte o botão agora**: com 2 segundos o hub desliga |
| Vermelha, com um X | Deu erro na missão (o terminal do Cyborthon mostra qual) |

## Para desligar o hub

Segure o botão do meio até a luz apagar (uns 2 segundos).

## Como saber se o hub está com o programa novo

Quando o programa começa, o hub mostra **OK**, e o terminal do Cyborthon escreve:

`cyborg_code (versão 2 de 08/12): toque no botão do meio cancela a missão`

Se não aparecer o **OK**, o hub está com um programa antigo: mande de novo o programa desta pasta (`robo/cyborg_code.py`).

## Se o hub desligar mesmo assim

Ligue o hub, conecte e clique em **Rodar**. No terminal, a linha "Da última vez, o hub…" conta por que ele desligou.
Clique em **Copiar tudo** no terminal e guarde esse texto para ver o que aconteceu.
