from pybricks.hubs import PrimeHub
from pybricks.pupdevices import Motor
from pybricks.parameters import Port, Direction, Stop, Button, Color
from pybricks.tools import wait, StopWatch
#Bibliotecas
# ============================================================
# CONFIGURAÇÕES
# ============================================================
PORTA_MOTOR_ESQUERDO = Port.E
PORTA_MOTOR_DIREITO = Port.B

DIRECAO_MOTOR_ESQUERDO = Direction.CLOCKWISE
DIRECAO_MOTOR_DIREITO = Direction.COUNTERCLOCKWISE

WHEEL_DIAMETER_MM = 60.0
AXLE_TRACK_MM = 148.0
#Configurações iniciais

MAX_SPEED = 400
MIN_SPEED = 80
ACCEL_DIST_MM = 80
DECEL_DIST_MM = 80
#Configurações de velocidade
KP_STRAIGHT = 6.0      # corrige o erro de agora (se o robô balançar, baixe para 4.5)
KI_STRAIGHT = 3.0      # zera o desvio constante (se balançar, baixe para 1.5)
MAX_INTEGRAL = 60      # limite do termo integral (evita acumular demais)
MAX_CORRECTION = 150
VELOCIDADE_MAX_RODAS = 700   # teto da velocidade das rodas, deixa folga para o giroscópio corrigir

TURN_SPEED_MAX = 800
TURN_SPEED_MIN = 50
TURN_KP = 12.0
TURN_TOLERANCE = 0.4        # precisão final desejada (graus) - máximo aceitável
TURN_COARSE_TOL = 2.0       # o giro rápido para aqui; o ajuste fino termina o resto
TURN_SETTLE_MS = 100
# Sentido do giro já detectado no seu robô (-1). Se mudar a montagem, troque para 1
TURN_SIGN = -1

VELOCIDADE_PADRAO = 500
DUTY_BATENTE = 40

# ============================================================
# HARDWARE
# ============================================================
hub = PrimeHub()
# Desativa a parada pelo botão central, que passa a abrir o menu de missões
hub.system.set_stop_button(None)

motor_esquerdo = Motor(PORTA_MOTOR_ESQUERDO, DIRECAO_MOTOR_ESQUERDO)
motor_direito = Motor(PORTA_MOTOR_DIREITO, DIRECAO_MOTOR_DIREITO)

C = Motor(Port.C, Direction.CLOCKWISE)
D = Motor(Port.D, Direction.CLOCKWISE)

WHEEL_CIRCUMFERENCE_MM = 3.1416 * WHEEL_DIAMETER_MM
# ============================================================
# BATERIA
# ========================================a====================
def verificar_bateria():
    # Tensão medida      Situação
    # 8.000 a 8.400 mV   Carga alta
    # 7.400 a 7.999 mV   Carga normal
    # 7.000 a 7.399 mV   Carga baixa
    # Abaixo de 7.000 mV Recomenda-se carregar

    tensao_mv = hub.battery.voltage()
    tensao_v = tensao_mv / 1000.0

    # Porcentagem ESTIMADA pela tensão: 6.800 mV = 0% e 8.300 mV = 100%
    porcentagem = _clamp((tensao_mv - 6800) * 100 // (8300 - 6800), 0, 100)

    print("--------------------------------")
    print("VERIFICAÇÃO DA BATERIA")
    print("Tensão:", tensao_mv, "mV")
    print("Tensão:", tensao_v, "V")
    print("Carga aproximada: {}%".format(int(porcentagem)))

    if tensao_v >= 8.0:
        print("Estado: carga alta")
    elif tensao_v >= 7.4:
        print("Estado: carga normal")
    elif tensao_v >= 7.0:
        print("Estado: carga baixa")
    else:
        print("Estado: bateria muito baixa — recomendado carregar")

    print("--------------------------------")


# ============================================================
# FUNÇÕES AUXILIARES
# ============================================================
class MissaoCancelada(Exception):
    pass


def verificar_cancelamento():
    # Dê um TOQUE no botão do MEIO para cancelar a missão: o robô para na mesma hora.
    # Só um toque rápido! Segurar o botão do meio por 2 segundos DESLIGA o hub
    # (isso é do firmware Pybricks e acontece mesmo com set_stop_button(None)).
    if Button.CENTER in hub.buttons.pressed():
        # Para tudo NA HORA (antes os motores continuavam girando até soltar o botão)
        motor_esquerdo.brake()
        motor_direito.brake()
        C.brake()
        D.brake()
        hub.light.on(Color.ORANGE)
        hub.display.char("X")
        raise MissaoCancelada()


def esperar(ms):
    # Igual ao wait(), mas dá para cancelar a missão no meio da espera
    relogio = StopWatch()
    while relogio.time() < ms:
        verificar_cancelamento()
        wait(10)


def _mm_to_motor_degrees(distancia_mm):
    return (distancia_mm / WHEEL_CIRCUMFERENCE_MM) * 360


def _clamp(valor, minimo, maximo):
    return max(minimo, min(maximo, valor))


def _heading():
    return hub.imu.heading()


def reset_heading(angulo=0):
    hub.imu.reset_heading(angulo)


def stop_robot(modo="brake"):
    if modo == "hold":
        motor_esquerdo.hold()
        motor_direito.hold()
    elif modo == "coast":
        motor_esquerdo.stop()
        motor_direito.stop()
    else:
        motor_esquerdo.brake()
        motor_direito.brake()


def calibrate():
    stop_robot()
    wait(300)
    hub.imu.reset_heading(0)
    print("Calibração concluída. Heading zerado.")


# ============================================================
# MOVIMENTO DO ROBÔ
# ============================================================
def drive_cm(distancia_cm, velocidade=MAX_SPEED, heading_alvo=None):
    distancia_mm = distancia_cm * 10
    sentido = 1 if distancia_mm >= 0 else -1
    distancia_alvo_deg = abs(_mm_to_motor_degrees(distancia_mm))

    # Velocidade muito alta (ex.: 999) deixa o robô sem folga para corrigir o rumo
    velocidade = _clamp(abs(velocidade), MIN_SPEED, VELOCIDADE_MAX_RODAS)

    if heading_alvo is None:
        heading_alvo = _heading()

    ang_ini_esq = motor_esquerdo.angle()
    ang_ini_dir = motor_direito.angle()

    accel_deg = abs(_mm_to_motor_degrees(ACCEL_DIST_MM))
    decel_deg = abs(_mm_to_motor_degrees(DECEL_DIST_MM))
    # Em distâncias curtas, cada rampa ocupa no máximo metade do trajeto
    accel_deg = min(accel_deg, distancia_alvo_deg / 2)
    decel_deg = min(decel_deg, distancia_alvo_deg / 2)

    watch = StopWatch()
    percorrido = 0
    integral = 0
    t_anterior = 0

    while True:
        percorrido_esq = abs(motor_esquerdo.angle() - ang_ini_esq)
        percorrido_dir = abs(motor_direito.angle() - ang_ini_dir)
        percorrido = (percorrido_esq + percorrido_dir) / 2

        restante = distancia_alvo_deg - percorrido
        if restante <= 0:
            break

        if percorrido < accel_deg and accel_deg > 0:
            fator = percorrido / accel_deg
            speed = MIN_SPEED + fator * (velocidade - MIN_SPEED)
        elif restante < decel_deg and decel_deg > 0:
            fator = restante / decel_deg
            speed = MIN_SPEED + fator * (velocidade - MIN_SPEED)
        else:
            speed = velocidade

        speed = _clamp(speed, MIN_SPEED, velocidade)

        erro = heading_alvo - _heading()

        # PI: o termo P corrige o erro de agora; o I acumula o erro que sobra
        # e vai zerando o desvio constante (roda mais fraca, atrito, etc.)
        agora = watch.time()
        dt = (agora - t_anterior) / 1000
        t_anterior = agora
        integral = _clamp(integral + KI_STRAIGHT * erro * dt, -MAX_INTEGRAL, MAX_INTEGRAL)
        correcao = _clamp(KP_STRAIGHT * erro + integral, -MAX_CORRECTION, MAX_CORRECTION)

        # O sentido vale só para a velocidade. A correção NÃO é multiplicada por ele,
        # senão ela empurra para o lado errado quando o robô anda de ré.
        motor_esquerdo.run(sentido * speed - correcao)
        motor_direito.run(sentido * speed + correcao)

        esperar(10)
        verificar_cancelamento()

        if watch.time() > 15000:
            print("Aviso: drive_cm excedeu o tempo limite de segurança.")
            break

    stop_robot()

    executado_cm = (percorrido / 360 * WHEEL_CIRCUMFERENCE_MM / 10) * sentido
    # "desvio" é o que importa: quanto o robô terminou fora do rumo em que começou
    print("drive_cm -> alvo: {} cm | executado: {:.1f} cm | heading final: {:.2f} | desvio: {:.2f}".format(
        distancia_cm, executado_cm, _heading(), _heading() - heading_alvo))


def _girar_ate(heading_alvo, velocidade, tolerancia, detectar_sentido=False, timeout=5000):
    """Giro rápido: desacelera de forma proporcional ao erro e para na tolerância dada."""
    global TURN_SIGN

    erro_ini = abs(heading_alvo - _heading())
    checou_sentido = not detectar_sentido
    watch = StopWatch()

    while True:
        erro = heading_alvo - _heading()

        if abs(erro) <= tolerancia:
            break

        # Proteção: se o erro aumentou, o sentido dos motores está invertido
        if not checou_sentido and watch.time() > 250:
            checou_sentido = True
            if abs(erro) > erro_ini + 5:
                TURN_SIGN = -TURN_SIGN
                print("Sentido do giro invertido. Usando TURN_SIGN =", TURN_SIGN)
                stop_robot()
                esperar(200)
                continue

        sentido = 1 if erro > 0 else -1
        speed = _clamp(TURN_KP * abs(erro), TURN_SPEED_MIN, velocidade)

        # Heading positivo = giro horário: esquerdo avança, direito recua
        motor_esquerdo.run(TURN_SIGN * sentido * speed)
        motor_direito.run(-TURN_SIGN * sentido * speed)

        esperar(10)
        verificar_cancelamento()

        if watch.time() > timeout:
            print("Aviso: giro excedeu o tempo limite de segurança.")
            break

    stop_robot()
    esperar(TURN_SETTLE_MS)


def _ajuste_fino(heading_alvo, tolerancia=TURN_TOLERANCE, max_tentativas=8):
    """Ajuste fino por pulsos curtos de potência.
    Cada pulso é medido com o robô parado. Se o robô passar do alvo (o sentido
    do erro inverte), a potência é reduzida pela metade em vez de insistir,
    evitando ficar balançando de um lado para o outro."""
    duty = 20
    ultimo_sentido = 0
    for _ in range(max_tentativas):
        verificar_cancelamento()
        h0 = _heading()
        erro = heading_alvo - h0
        if abs(erro) <= tolerancia:
            return True

        sentido = 1 if erro > 0 else -1

        # Passou do alvo: reduz a potência em vez de insistir
        if ultimo_sentido != 0 and sentido != ultimo_sentido:
            duty = _clamp(duty * 0.5, 8, 80)
        ultimo_sentido = sentido

        motor_esquerdo.dc(TURN_SIGN * sentido * duty)
        motor_direito.dc(-TURN_SIGN * sentido * duty)
        esperar(30)
        stop_robot()
        esperar(120)

        moveu = abs(_heading() - h0)
        if moveu < 0.05:
            duty = _clamp(duty + 6, 8, 60)   # não saiu do lugar: aumenta um pouco
    return False


def turn_degrees(angulo, velocidade=TURN_SPEED_MAX):
    heading_alvo = _heading() + angulo

    # 1) Giro rápido até ficar a poucos graus do alvo
    _girar_ate(heading_alvo, velocidade, TURN_COARSE_TOL, detectar_sentido=True)

    # 2) Ajuste fino até chegar na tolerância final
    ok = _ajuste_fino(heading_alvo)
    if not ok:
        print("Aviso: ajuste fino não atingiu a tolerância.")

    # 3) Termina segurando para o robô não escorregar
    stop_robot("hold")

    erro_residual = heading_alvo - _heading()
    print("turn_degrees -> alvo: {}° | heading final: {:.1f}° | erro residual: {:.2f}°".format(
        angulo, _heading(), erro_residual))


# ============================================================
# ANEXOS (MOTORES C e D)
# ============================================================
def anexo(motor, graus, velocidade=VELOCIDADE_PADRAO, esperar=True):
    motor.run_angle(velocidade, graus, Stop.HOLD, False)
    if esperar:
        esperar_anexo(motor)


def ir_para(motor, alvo, velocidade=VELOCIDADE_PADRAO, esperar=True):
    motor.run_target(velocidade, alvo, Stop.HOLD, False)
    if esperar:
        esperar_anexo(motor)


def girar_tempo(motor, velocidade, ms, esperar=True):
    motor.run_time(velocidade, ms, Stop.HOLD, False)
    if esperar:
        esperar_anexo(motor)


def girar(motor, velocidade):
    motor.run(velocidade)


def parar_anexo(motor, modo="hold"):
    if modo == "coast":
        motor.stop()
    elif modo == "brake":
        motor.brake()
    else:
        motor.hold()


def posicao(motor):
    return motor.angle()


def zerar(motor, angulo=0):
    motor.reset_angle(angulo)


def esperar_anexo(motor):
    while not motor.done():
        esperar(10)
        verificar_cancelamento()


def mover_ate_batente(motor, velocidade=-200, duty=DUTY_BATENTE):
    return motor.run_until_stalled(velocidade, Stop.HOLD, duty)


def calibrar_anexo(motor, velocidade=-200, duty=DUTY_BATENTE, angulo=0):
    mover_ate_batente(motor, velocidade, duty)
    zerar(motor, angulo)


def calibrar_anexos(velocidade_c=-200, velocidade_d=-200, duty=DUTY_BATENTE):
    calibrar_anexo(C, velocidade_c, duty)
    calibrar_anexo(D, velocidade_d, duty)


def anexos(graus_c, graus_d, velocidade_c=VELOCIDADE_PADRAO, velocidade_d=VELOCIDADE_PADRAO):
    C.run_angle(velocidade_c, graus_c, Stop.HOLD, False)
    D.run_angle(velocidade_d, graus_d, Stop.HOLD, False)
    while not (C.done() and D.done()):
        esperar(10)
        verificar_cancelamento()


def ir_para_dois(alvo_c, alvo_d, velocidade_c=VELOCIDADE_PADRAO, velocidade_d=VELOCIDADE_PADRAO):
    C.run_target(velocidade_c, alvo_c, Stop.HOLD, False)
    D.run_target(velocidade_d, alvo_d, Stop.HOLD, False)
    while not (C.done() and D.done()):
        esperar(10)
        verificar_cancelamento()


def girar_junto(*args):
    if len(args) == 0 or len(args) % 3 != 0 or len(args) > 12:
        raise ValueError("girar_junto: use de 1 a 4 motores, com 1 valor e 1 velocidade para cada")

    n = len(args) // 3
    cm_esq = None
    cm_dir = None
    vel_esq = 0
    vel_dir = 0
    ativos = []

    for i in range(n):
        motor = args[i]
        valor = args[n + i]
        velocidade = args[2 * n + i]

        if motor is motor_esquerdo:
            cm_esq = valor
            vel_esq = velocidade
        elif motor is motor_direito:
            cm_dir = valor
            vel_dir = velocidade
        else:
            # Anexos começam já, em segundo plano
            motor.run_angle(velocidade, valor, Stop.HOLD, False)
            ativos.append(motor)

    if cm_esq is not None and cm_dir is not None and cm_esq == cm_dir:
        # Rodas iguais: reta com giroscópio (bloqueia até as rodas chegarem)
        drive_cm(cm_esq, min(abs(vel_esq), abs(vel_dir)))
    else:
        # Curva ou pivô: sem giroscópio
        if cm_esq is not None:
            motor_esquerdo.run_angle(vel_esq, _mm_to_motor_degrees(cm_esq * 10), Stop.HOLD, False)
            ativos.append(motor_esquerdo)
        if cm_dir is not None:
            motor_direito.run_angle(vel_dir, _mm_to_motor_degrees(cm_dir * 10), Stop.HOLD, False)
            ativos.append(motor_direito)

    while True:
        todos_prontos = True
        for motor in ativos:
            if not motor.done():
                todos_prontos = False
        if todos_prontos:
            break
        esperar(10)
        verificar_cancelamento()


def parar(modo="hold"):
    parar_anexo(C, modo)
    parar_anexo(D, modo)


def giro_sem_kp(angulo, velocidade=300):
    # Giro sem KP: velocidade fixa, depois devagar, depois corrige o que sobrar
    # Ex.: giro_sem_kp(-30)  ou  giro_sem_kp(-30, 200)
    global TURN_SIGN
    alvo = _heading() + angulo
    lenta = 60
    velocidade = _clamp(abs(velocidade), lenta, 500)  # acima de 500 passa do ângulo

    def girar_ate_faltar(vel, faltando, limite_ms, parar=True):
        global TURN_SIGN
        sentido = 1 if alvo - _heading() > 0 else -1
        erro_ini = abs(alvo - _heading())
        checou = False
        watch = StopWatch()
        while sentido * (alvo - _heading()) > faltando:
            motor_esquerdo.run(TURN_SIGN * sentido * vel)
            motor_direito.run(-TURN_SIGN * sentido * vel)
            esperar(5)
            verificar_cancelamento()
            # Se o erro aumentou, os motores estão girando ao contrário: inverte
            if not checou and watch.time() > 250:
                checou = True
                if abs(alvo - _heading()) > erro_ini + 5:
                    TURN_SIGN = -TURN_SIGN
                    print("Sentido do giro invertido. Usando TURN_SIGN =", TURN_SIGN)
            if watch.time() > limite_ms:
                print("Aviso: giro excedeu o tempo limite.")
                break
        if parar:
            stop_robot("hold")
            esperar(TURN_SETTLE_MS)

    girar_ate_faltar(velocidade, 20, 5000, parar=False)  # 1) rápido até faltar 20°
    girar_ate_faltar(lenta, 1, 3000)                     # 2) devagar até perto
    for _ in range(6):                                   # 3) corrige o que sobrou
        if abs(alvo - _heading()) <= TURN_TOLERANCE:
            break
        girar_ate_faltar(lenta, TURN_TOLERANCE / 2, 1500)

    print("giro_sem_kp -> alvo: {}° | heading final: {:.1f}° | erro residual: {:.2f}°".format(
        angulo, _heading(), alvo - _heading()))


def giro_ate_travar(angulo, velocidade=300, tempo_travado=300):
    # Gira até o ângulo, mas PARA se o robô travar no caminho (bateu em algo).
    # "Travado" = girou menos de 1 grau em 'tempo_travado' ms.
    # Ex.: giro_ate_travar(90) -> se bater em 45°, para em 45° e segue a missão.
    # Devolve quantos graus ele girou de verdade.
    inicio = _heading()
    alvo = inicio + angulo
    sentido = 1 if angulo > 0 else -1
    velocidade = _clamp(abs(velocidade), 60, 500)

    watch = StopWatch()
    ref_heading = _heading()
    ref_tempo = 0

    while sentido * (alvo - _heading()) > TURN_TOLERANCE:
        faltando = abs(alvo - _heading())
        vel = velocidade if faltando > 20 else 60   # devagar no final
        motor_esquerdo.run(TURN_SIGN * sentido * vel)
        motor_direito.run(-TURN_SIGN * sentido * vel)
        esperar(5)
        verificar_cancelamento()

        # A cada 'tempo_travado' ms, vê se girou pelo menos 1 grau
        agora = watch.time()
        if agora - ref_tempo >= tempo_travado:
            if abs(_heading() - ref_heading) < 1:
                print("giro_ate_travar: travou!")
                break
            ref_heading = _heading()
            ref_tempo = agora

        if agora > 5000:
            print("Aviso: giro excedeu o tempo limite.")
            break

    stop_robot("hold")
    esperar(TURN_SETTLE_MS)

    girou = _heading() - inicio
    print("giro_ate_travar -> alvo: {}° | girou: {:.1f}°".format(angulo, girou))
    return girou


# ============================================================
# MISSÕES
# ============================================================
def missao_1():
    esperar(500)
    drive_cm(50, 9999)
    drive_cm(-56, 99999)
    esperar(5000)
    drive_cm(72.6, 1000)
    anexo(D, 700, 9999)
    drive_cm(11)
    anexo(D, -300, 99999)
    drive_cm(-15)
    anexo(D, -100, 999999)
    drive_cm(7)
    anexo(D, 500, 99999)
    drive_cm(2)
    anexo(D, 400, 99999)
    drive_cm(8)
    anexo(D, -400, 99999)
    drive_cm(-13)
    turn_degrees(-38, 1000)
    esperar(200)
    anexo(C, 1450, 99999)
    drive_cm(11)
    anexo(C, -1500, 99999)
    drive_cm(-29)
    turn_degrees(60)
    drive_cm(-100, 2000)
    esperar(2800)
    drive_cm(65, 2000)
    turn_degrees(-41)
    drive_cm(20)
    drive_cm(-30)
    turn_degrees(70)
    drive_cm(-100, 10000)

def missao_2():
    drive_cm(68, 600)
    turn_degrees(-40, 9999)
    drive_cm(1, 99999)
    giro_ate_travar(-30, 99999)
    turn_degrees(60, 200)
    drive_cm(-100, 99999)
    esperar(4000)
    drive_cm(62, 999999)
    turn_degrees(14.8, 999999)
    drive_cm(7)
    anexo(C, -800, 1000)
    esperar(10)
    drive_cm(-120, 9999999)
    
def missao_3():
    drive_cm(5, 999999)
    turn_degrees(-60, 999999)
    drive_cm(63, 999999)
    turn_degrees(-16, 999999)
    anexo(D, -1800, 9999999)
    drive_cm(-9, 200)
    drive_cm(14, 200)
    anexo(D, 2000, 9999999)
    drive_cm(-10, 200)
    turn_degrees(16, 999999)
    drive_cm(7.3, 999999)
    anexo(C, 3000, 9999999)
    anexo(C, -3000, 9999999)
    turn_degrees(20, 999999)
    drive_cm(-100, 9999999)
    pass


def missao_4():
    drive_cm(13, 99999999)
    turn_degrees(53, 99999999)
    drive_cm(19, 99999999)
    anexo(C, 1000, 99999999)
    drive_cm(-100, 9999999)
    pass


def missao_5():
    drive_cm(60, 9999999)
    turn_degrees(88, 9999999)
    drive_cm(23, 9999999)
    turn_degrees(-88.5, 9999)
    drive_cm(16, 99999)
    #drive_cm(-23, 9999)
    pass


def missao_6():
 

    verificar_bateria()
    pass
def missao_7():
    drive_cm(43, 99999)
    turn_degrees(-50, 99999)
    drive_cm(44, 9999)
    turn_degrees(84, 250)
    drive_cm(16.5, 150)
    esperar(150)
    turn_degrees(-71, 999)
    drive_cm(-100, 99099)

def missao_8():
    drive_cm(60, 9999)
    turn_degrees(-18, 9999)
    anexo(D, -350, 9999)
    drive_cm(7, 200)
    anexo(D, -1000, 9999)
    drive_cm(-3, 200)
    turn_degrees(-10, 9999)
    drive_cm(1, 200)
    anexo(D, 3000, 9999)
    anexo(D, -2000, 9999)
    drive_cm(-100, 9999)

def missao_9():
    drive_cm(51, 999)
    anexo(C, -800, 1000)
    drive_cm(-100, 400)
    esperar(500)
    drive_cm(49, 999)
    anexo(D, 400, 1000)
    drive_cm(3, 999)
    anexo(D, 750, 1000)
    drive_cm(-17.85, 400)
    anexo(D, -1000, 1000)

missoes = [
    missao_1,
    missao_2,
    missao_3,
    missao_4,
    missao_5,
    missao_6,
    missao_7,
    missao_8,
    missao_9
]


# ============================================================
# MENU
# ============================================================
def mostrar_missao(indice):
    hub.light.on(Color.BLUE)
    hub.display.char(str(indice + 1))


ultimo_aperto_ms = 0


def esperar_soltar():
    # Espera soltar os botões. Se o botão do MEIO ficar apertado tempo demais,
    # a luz fica VERMELHA para avisar: com 2 segundos o hub desliga.
    global ultimo_aperto_ms
    botoes = set()
    relogio = StopWatch()
    avisou = False
    while hub.buttons.pressed():
        botoes |= set(hub.buttons.pressed())
        if not avisou and Button.CENTER in hub.buttons.pressed() and relogio.time() > 700:
            hub.light.on(Color.RED)
            avisou = True
        wait(10)
    ultimo_aperto_ms = relogio.time()
    if Button.CENTER in botoes and ultimo_aperto_ms > 700:
        print("Cuidado: o botão do meio ficou apertado", ultimo_aperto_ms, "ms. Com 2000 ms o hub desliga.")
    wait(30)
    return botoes


def esperar_clique():
    while not hub.buttons.pressed():
        wait(10)
    return esperar_soltar()


def executar_missao(indice):
    hub.light.on(Color.GREEN)
    hub.display.char(str(indice + 1))
    try:
        missoes[indice]()
    except MissaoCancelada:
        # Espera soltar os botões para não contar como um clique no menu
        esperar_soltar()
        print("Missão", indice + 1, "cancelada. Botão do meio apertado por", ultimo_aperto_ms, "ms.")
    except Exception as erro:
        # Qualquer outro erro: mostra no console e volta para o menu de missões
        print("ERRO na missão", indice + 1, ":", erro)
        hub.light.on(Color.RED)
        hub.display.char("X")
        wait(1500)
    stop_robot()
    parar()
    hub.light.on(Color.BLUE)
    wait(800)


# ============================================================
# PROGRAMA PRINCIPAL (sempre por último)
# ============================================================
def diagnostico_inicial():
    # Mostra no terminal a versão do programa e POR QUE o hub desligou da última vez
    print("cyborg_code (versão 3 de 09/12): toque no botão do meio cancela a missão")
    try:
        from pybricks import version
        print("Firmware:", version)
    except Exception:
        pass
    motivo = None
    try:
        motivo = hub.system.info()["reset_reason"]
    except Exception:
        try:
            motivo = hub.system.reset_reason()
        except Exception:
            pass
    explicacao = {
        0: "foi desligado normalmente (botão do meio segurado 2 s, bateria fraca ou parado sem programa).",
        1: "reiniciou sozinho (por exemplo, depois de atualizar o firmware).",
        2: "TRAVOU (erro no firmware do hub). Não foi o botão nem a bateria.",
    }
    if motivo is not None:
        print("Da última vez, o hub", explicacao.get(motivo, "parou por um motivo desconhecido ({}).".format(motivo)))
    print("Bateria:", hub.battery.voltage(), "mV")
    # "OK" na tela do hub = esta versão nova está rodando
    hub.display.text("OK", on=300, off=50)


diagnostico_inicial()
calibrate()

missao_atual = 0

try:
    while True:
        try:
            mostrar_missao(missao_atual)
            botoes = esperar_clique()

            if Button.CENTER in botoes:
                executar_missao(missao_atual)
            elif Button.RIGHT in botoes:
                missao_atual = (missao_atual + 1) % len(missoes)
            elif Button.LEFT in botoes:
                missao_atual = (missao_atual - 1) % len(missoes)
        except MissaoCancelada:
            # Toque no botão do meio fora de uma missão: só ignora
            esperar_soltar()
        except Exception as erro:
            # Qualquer erro no menu: mostra e CONTINUA (o programa não pode parar,
            # porque o programa terminando com o Bluetooth ligado pode desligar o hub)
            print("Erro no menu (o programa continua):", erro)
            wait(500)
except SystemExit:
    if Button.CENTER in hub.buttons.pressed():
        print("Programa parado: o botão do meio ficou segurado 2 s, então o hub vai desligar.")
    else:
        print("Programa parado pelo app.")
    raise
    
     