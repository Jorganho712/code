// Sugestões enquanto você digita, para Pybricks e para SPIKE.
// Mostra a lista certa conforme o sistema escolhido no alto do app.

const PYBRICKS = {
  raiz: [
    ['PrimeHub', 'PrimeHub()', 'O hub SPIKE Prime (luz, tela, giroscópio, botões, bateria).'],
    ['Motor', 'Motor(Port.${1:A}, Direction.${2:CLOCKWISE})', 'Cria um motor numa porta.'],
    ['DriveBase', 'DriveBase(${1:motor_esquerdo}, ${2:motor_direito}, wheel_diameter=${3:56}, axle_track=${4:112})', 'Base com duas rodas, para andar e girar.'],
    ['ColorSensor', 'ColorSensor(Port.${1:A})', 'Sensor de cor.'],
    ['UltrasonicSensor', 'UltrasonicSensor(Port.${1:A})', 'Sensor de distância.'],
    ['ForceSensor', 'ForceSensor(Port.${1:A})', 'Sensor de força (botão).'],
    ['wait', 'wait(${1:1000})', 'Espera em milissegundos (1000 = 1 segundo).'],
    ['StopWatch', 'StopWatch()', 'Cronômetro: .time() devolve os milissegundos.'],
    ['Port', 'Port.', 'Portas A até F.'], ['Direction', 'Direction.', 'Sentido do motor.'], ['Stop', 'Stop.', 'Como o motor para.'],
    ['Color', 'Color.', 'Cores.'], ['Button', 'Button.', 'Botões do hub.'], ['Axis', 'Axis.', 'Eixos X, Y, Z.'],
    ['multitask', 'multitask(${1:tarefa1()}, ${2:tarefa2()})', 'Roda tarefas ao mesmo tempo (com async).'],
    ['run_task', 'run_task(${1:main()})', 'Roda a função async principal.'],
  ],
  pontos: {
    Port: 'A B C D E F', Direction: 'CLOCKWISE COUNTERCLOCKWISE', Stop: 'COAST BRAKE HOLD NONE COAST_SMART BRAKE_SMART',
    Color: 'RED ORANGE YELLOW GREEN CYAN BLUE VIOLET MAGENTA WHITE GRAY BLACK NONE', Button: 'LEFT RIGHT CENTER BLUETOOTH', Axis: 'X Y Z',
    'hub.imu': 'heading() reset_heading(${1:0}) tilt() acceleration() angular_velocity() ready() stationary() up()',
    'hub.display': 'text("${1:Oi}") number(${1:0}) char("${1:A}") icon(${1:Icon.HAPPY}) pixel(${1:0}, ${2:0}) off() orientation(${1:Side.TOP})',
    'hub.light': 'on(Color.${1:GREEN}) off() blink(Color.${1:RED}, [${2:500}, ${3:500}])',
    'hub.speaker': 'beep(${1:500}, ${2:100}) volume(${1:100}) play_notes([${1:"C4/4"}])',
    'hub.battery': 'voltage() current()', 'hub.buttons': 'pressed()', 'hub.system': 'set_stop_button(${1:None}) shutdown()',
    hub: 'imu display light speaker battery buttons system ble',
    motor: 'run(${1:500}) run_angle(${1:500}, ${2:90}) run_target(${1:500}, ${2:0}) run_time(${1:500}, ${2:1000}) run_until_stalled(${1:500}) stop() brake() hold() angle() speed() reset_angle(${1:0}) dc(${1:50}) done() stalled() load()',
    base: 'straight(${1:100}) turn(${1:90}) drive(${1:200}, ${2:0}) stop() distance() angle() reset() settings(${1:straight_speed=300}) use_gyro(${1:True}) curve(${1:100}, ${2:90}) done() stalled()',
  },
};

const SPIKE = {
  raiz: [
    ['runloop', 'runloop', 'Roda funções async: runloop.run(main()).'],
    ['motor', 'motor', 'Controle dos motores: motor.run_for_degrees(port.A, 360, 500).'],
    ['motor_pair', 'motor_pair', 'Duas rodas juntas: motor_pair.pair(...) e motor_pair.move(...).'],
    ['port', 'port', 'Portas do hub: port.A até port.F.'],
    ['color_sensor', 'color_sensor', 'Sensor de cor.'], ['distance_sensor', 'distance_sensor', 'Sensor de distância.'],
    ['force_sensor', 'force_sensor', 'Sensor de força.'], ['light_matrix', 'light_matrix', 'A tela de luzes 5x5.'],
    ['motion_sensor', 'motion_sensor', 'Giroscópio e acelerômetro do hub.'], ['sound', 'sound', 'Sons do hub.'],
    ['color', 'color', 'Cores: color.RED, color.GREEN...'],
    ['async main', 'async def main():\n    ${1:pass}\n\nrunloop.run(main())', 'Começo de programa SPIKE.'],
  ],
  pontos: {
    port: 'A B C D E F',
    motor: 'run(port.${1:A}, ${2:500}) run_for_degrees(port.${1:A}, ${2:360}, ${3:500}) run_for_time(port.${1:A}, ${2:1000}, ${3:500}) run_to_absolute_position(port.${1:A}, ${2:0}, ${3:500}) run_to_relative_position(port.${1:A}, ${2:0}, ${3:500}) stop(port.${1:A}) velocity(port.${1:A}) relative_position(port.${1:A}) absolute_position(port.${1:A}) reset_relative_position(port.${1:A}, ${2:0}) set_duty_cycle(port.${1:A}, ${2:5000})',
    motor_pair: 'pair(motor_pair.PAIR_1, port.${1:A}, port.${2:B}) move(motor_pair.PAIR_1, ${1:0}) move_for_degrees(motor_pair.PAIR_1, ${1:360}, ${2:0}) move_for_time(motor_pair.PAIR_1, ${1:1000}, ${2:0}) move_tank(motor_pair.PAIR_1, ${1:500}, ${2:500}) move_tank_for_degrees(motor_pair.PAIR_1, ${1:360}, ${2:500}, ${3:500}) stop(motor_pair.PAIR_1) unpair(motor_pair.PAIR_1) PAIR_1 PAIR_2 PAIR_3',
    runloop: 'run(${1:main()}) sleep_ms(${1:1000}) until(${1:funcao})',
    color_sensor: 'color(port.${1:A}) reflection(port.${1:A}) rgbi(port.${1:A})',
    distance_sensor: 'distance(port.${1:A}) clear(port.${1:A})',
    force_sensor: 'force(port.${1:A}) pressed(port.${1:A}) raw(port.${1:A})',
    light_matrix: 'write("${1:Oi}") show_image(light_matrix.${1:IMAGE_HAPPY}) clear() set_pixel(${1:0}, ${2:0}, ${3:100}) get_pixel(${1:0}, ${2:0}) set_orientation(${1:0})',
    motion_sensor: 'tilt_angles() reset_yaw(${1:0}) acceleration() angular_velocity() up_face() gesture() stable()',
    sound: 'beep(${1:440}, ${2:500}, ${3:100}) stop() volume(${1:100})',
    color: 'BLACK MAGENTA PURPLE BLUE AZURE TURQUOISE GREEN YELLOW ORANGE RED WHITE UNKNOWN',
  },
};

// Separa "a(1, 2) b c(3)" em ["a(1, 2)", "b", "c(3)"] (respeitando parênteses e colchetes)
function separar(texto) {
  const partes = [];
  let atual = '';
  let fundo = 0;
  for (const ch of texto) {
    if ('([{'.includes(ch)) fundo++;
    if (')]}'.includes(ch)) fundo--;
    if (ch === ' ' && fundo === 0) { if (atual) partes.push(atual); atual = ''; } else atual += ch;
  }
  if (atual) partes.push(atual);
  return partes;
}

export default {
  nome: 'Autocompletar Pybricks e SPIKE',
  descricao: 'Sugere comandos do Pybricks ou do SPIKE enquanto você digita (Ctrl+Espaço também mostra).',

  ativar(app) {
    const m = app.editor.monaco;
    const K = m.languages.CompletionItemKind;
    const regra = m.languages.CompletionItemInsertTextRule.InsertAsSnippet;

    app.registrar(m.languages.registerCompletionItemProvider('python', {
      triggerCharacters: ['.'],
      provideCompletionItems(model, pos) {
        const dados = app.sistema() === 'spike' ? SPIKE : PYBRICKS;
        const linha = model.getLineContent(pos.lineNumber).slice(0, pos.column - 1);
        const w = model.getWordUntilPosition(pos);
        const range = new m.Range(pos.lineNumber, w.startColumn, pos.lineNumber, w.endColumn);
        const antes = linha.slice(0, w.startColumn - 1).match(/([A-Za-z_][\w.]*)\.$/);
        const item = (rotulo, texto, doc, tipo) => ({
          label: rotulo, kind: tipo, insertText: texto, insertTextRules: regra, documentation: doc, range,
          detail: app.sistema() === 'spike' ? 'SPIKE' : 'Pybricks',
        });
        if (antes) {
          let alvo = antes[1];
          let lista = dados.pontos[alvo];
          if (!lista && app.sistema() !== 'spike') {
            // variável qualquer: adivinha pelo nome se é base de rodas ou motor
            alvo = /base|robo|drive|rodas/i.test(alvo) ? 'base' : /hub/i.test(alvo) ? null : 'motor';
            lista = alvo && dados.pontos[alvo];
          }
          if (!lista) return { suggestions: [] };
          return {
            suggestions: separar(lista).map((t) => {
              const nome = t.replace(/\(.*$/s, '');
              return item(nome, t, '', t.includes('(') ? K.Method : K.Constant);
            }),
          };
        }
        return { suggestions: dados.raiz.map(([r, t, d]) => item(r, t, d, K.Class)) };
      },
    }));
  },
};
