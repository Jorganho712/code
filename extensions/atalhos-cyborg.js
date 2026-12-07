// Atalhos para as funções do código do robô Cyborg (cyborg_code.py).
// Digite o começo do nome (ex.: "drive") e escolha na lista: o app completa com os valores.

export default {
  nome: 'Atalhos do Cyborg',
  descricao: 'Completa drive_cm, turn_degrees, giro_sem_kp, girar_junto, anexo e cria missões novas.',

  ativar(app) {
    app.snippets.adicionar([
      { nome: 'drive_cm', codigo: 'drive_cm(${1:30}, ${2:400})', descricao: 'Anda reto com o giroscópio: (centímetros, velocidade). Negativo = para trás.' },
      { nome: 'turn_degrees', codigo: 'turn_degrees(${1:90}, ${2:300})', descricao: 'Gira o robô: (graus, velocidade).' },
      { nome: 'giro_sem_kp', codigo: 'giro_sem_kp(${1:90}, ${2:300})', descricao: 'Giro simples sem KP: (graus, velocidade).' },
      { nome: 'giro_ate_travar', codigo: 'giro_ate_travar(${1:90}, ${2:300}, ${3:300})', descricao: 'Gira até chegar ou até travar: (graus, velocidade, ms parado).' },
      { nome: 'girar_junto', codigo: 'girar_junto(${1:C}, motor_esquerdo, motor_direito, ${2:-830}, ${3:30}, ${4:30}, ${5:999}, ${6:400}, ${7:400})', descricao: 'Motores ao mesmo tempo: motores, depois graus/cm, depois velocidades.' },
      { nome: 'anexo', codigo: 'anexo(${1:C}, ${2:-800}, ${3:1000})', descricao: 'Gira um anexo: (motor, graus, velocidade).' },
      { nome: 'ir_para', codigo: 'ir_para(${1:C}, ${2:0}, ${3:500})', descricao: 'Leva o anexo até um ângulo: (motor, alvo, velocidade).' },
      { nome: 'verificar_bateria', codigo: 'verificar_bateria()', descricao: 'Mostra a bateria no terminal.' },
      { nome: 'missao', codigo: 'def missao_${1:9}():\n    ${2:drive_cm(30, 400)}\n', descricao: 'Começo de uma missão nova.', detalhe: 'modelo' },
    ]);

    app.ui.comando({
      id: 'nova-missao',
      nome: 'Cyborg: inserir missão nova',
      atalho: 'ctrl+shift+m',
      executar() {
        const n = (app.editor.texto().match(/def missao_(\d+)/g) || []).map((s) => Number(s.match(/\d+/)[0]));
        const prox = n.length ? Math.max(...n) + 1 : 1;
        app.editor.inserirSnippet(`def missao_${prox}():\n    \${1:drive_cm(30, 400)}\n`);
      },
    });
  },
};
