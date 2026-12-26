/*
  MRUV Lab — Código para Arduino Uno
  ----------------------------------
  Rampa de 50 cm con:
    - 2 motores al inicio (lanzador) con driver L298N
    - 3 sensores infrarrojos (IR1 a 10 cm, IR2 a 25 cm, IR3 a 40 cm)
    - 1 sensor ultrasónico HC-SR04 al final de la rampa
    - (opcional) 1 servo que inclina la rampa a 0°, 10° o 20°

  Se comunica con la app web "MRUV Lab — Monitor Cinemático" por USB a 9600 baud.

  Comandos que recibe (cada uno termina en salto de línea):
    0 = STOP motores   1, 2, 3, 4 = velocidad (4 = máxima)
    A = rampa 0° (horizontal)   B = 10° bajada   C = 20° bajada
    E = estado de los sensores  R = reiniciar la prueba

  >>> Si cambian algún cable, solo editen la sección "CONFIGURACIÓN". <<<
*/

#include <Servo.h>

// ======================= CONFIGURACIÓN =======================

// Driver L298N (motor 1 = A, motor 2 = B)
const int PIN_ENA = 5;   // PWM motor 1
const int PIN_IN1 = 7;
const int PIN_IN2 = 8;
const int PIN_ENB = 6;   // PWM motor 2
const int PIN_IN3 = 9;
const int PIN_IN4 = 11;

// Si un motor gira al revés, cambien su valor a true
const bool INVERTIR_MOTOR_1 = false;
const bool INVERTIR_MOTOR_2 = false;

// Fuerza (PWM 0-255) de cada velocidad: 0 = STOP, 1, 2, 3, 4 = máxima
const int PWM_NIVEL[5] = {0, 120, 160, 210, 255};

// Sensores infrarrojos (salida digital "OUT" del módulo)
const int PIN_IR1 = 2;
const int PIN_IR2 = 3;
const int PIN_IR3 = 4;
// La mayoría de módulos IR (FC-51, TCRT5000) dan LOW cuando detectan.
// Si los suyos dan HIGH al detectar, cambien esto a HIGH.
const int IR_DETECTA = LOW;

// Sensor ultrasónico HC-SR04
const int PIN_TRIG = 12;
const int PIN_ECHO = 13;

// Servo de la rampa (si no tienen servo, pongan false)
const bool USAR_SERVO = true;
const int PIN_SERVO = 10;
// Posición del servo (en grados del servo) para cada inclinación.
// Ajústenlas hasta que la rampa quede a 0°, 10° y 20° medidos con transportador.
const int SERVO_POS_A = 90;   // 0°  horizontal
const int SERVO_POS_B = 100;  // 10° bajada
const int SERVO_POS_C = 110;  // 20° bajada

// Distancias entre sensores (metros): 10→25 cm y 25→40 cm
const float D12 = 0.15;
const float D23 = 0.15;

// Si el carrito no llega al siguiente sensor en este tiempo, se cancela la prueba
const unsigned long TIEMPO_MAX_TRAMO_MS = 5000;

const float G = 9.81;

// ==================== FIN DE CONFIGURACIÓN ====================

Servo servoRampa;

enum Estado { ESPERANDO_IR1, ESPERANDO_IR2, ESPERANDO_IR3, ESPERANDO_PARADA };
Estado estado = ESPERANDO_IR1;

unsigned long t1 = 0, t2 = 0, t3 = 0;  // micros() en cada sensor
float anguloGrados = 20.0;             // inclinación actual
int nivelMotor = 0;
bool ir1EstuvoLibre = false;  // la prueba empieza solo cuando IR1 pasa de libre a detectado

// Para saber cuándo el carrito se detuvo después de IR3
unsigned long inicioParada = 0;
unsigned long ultimoCambio = 0;
float ultimaDistancia = -1;

// ---------- Motores ----------
void moverMotor(int pinEn, int pinA, int pinB, bool invertir, int pwm) {
  if (pwm <= 0) {
    digitalWrite(pinA, LOW);
    digitalWrite(pinB, LOW);
    analogWrite(pinEn, 0);
    return;
  }
  digitalWrite(pinA, invertir ? LOW : HIGH);
  digitalWrite(pinB, invertir ? HIGH : LOW);
  analogWrite(pinEn, pwm);
}

void ponerMotores(int nivel) {
  nivelMotor = constrain(nivel, 0, 4);
  int pwm = PWM_NIVEL[nivelMotor];
  moverMotor(PIN_ENA, PIN_IN1, PIN_IN2, INVERTIR_MOTOR_1, pwm);
  moverMotor(PIN_ENB, PIN_IN3, PIN_IN4, INVERTIR_MOTOR_2, pwm);
  if (nivelMotor == 0) {
    Serial.println(F("Motores: STOP"));
  } else {
    Serial.print(F("Motores: velocidad "));
    Serial.print(nivelMotor);
    Serial.print(F(" (PWM "));
    Serial.print(pwm);
    Serial.println(F(")"));
  }
}

// ---------- Rampa ----------
void ponerAngulo(char codigo) {
  int posServo = SERVO_POS_A;
  if (codigo == 'A') { anguloGrados = 0;  posServo = SERVO_POS_A; }
  if (codigo == 'B') { anguloGrados = 10; posServo = SERVO_POS_B; }
  if (codigo == 'C') { anguloGrados = 20; posServo = SERVO_POS_C; }
  if (USAR_SERVO) servoRampa.write(posServo);
  Serial.print(F("Rampa: "));
  Serial.print((int)anguloGrados);
  Serial.println(anguloGrados == 0 ? F(" grados (Horizontal)") : F(" grados (Bajada)"));
}

// ---------- Sensores ----------
bool irDetecta(int pin) {
  return digitalRead(pin) == IR_DETECTA;
}

// Distancia del HC-SR04 en cm (-1 si no hay eco)
float medirDistanciaCm() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long dur = pulseIn(PIN_ECHO, HIGH, 25000UL);  // máx ~4 m
  if (dur == 0) return -1;
  return dur * 0.0343 / 2.0;
}

void imprimirEstado() {
  Serial.println(F("--- ESTADO DE SENSORES ---"));
  Serial.print(F("IR1: ")); Serial.println(irDetecta(PIN_IR1) ? F("DETECTADO") : F("LIBRE"));
  Serial.print(F("IR2: ")); Serial.println(irDetecta(PIN_IR2) ? F("DETECTADO") : F("LIBRE"));
  Serial.print(F("IR3: ")); Serial.println(irDetecta(PIN_IR3) ? F("DETECTADO") : F("LIBRE"));
  float d = medirDistanciaCm();
  Serial.print(F("Ultrasonico: "));
  if (d < 0) Serial.println(F("sin eco"));
  else { Serial.print(d, 1); Serial.println(F(" cm")); }
  Serial.print(F("Rampa: ")); Serial.print((int)anguloGrados); Serial.println(F(" grados"));
  Serial.print(F("Motores: nivel ")); Serial.println(nivelMotor);
}

void reiniciarPrueba(bool avisar) {
  estado = ESPERANDO_IR1;
  t1 = t2 = t3 = 0;
  ultimaDistancia = -1;
  ir1EstuvoLibre = false;
  if (avisar) Serial.println(F(">>> Prueba reiniciada. Esperando paso por IR1..."));
}

// ---------- Resultados ----------
void imprimirLinea(const __FlashStringHelper *etiqueta, float valor, int decimales, const __FlashStringHelper *unidad) {
  Serial.print(etiqueta);
  Serial.print(valor, decimales);
  Serial.print(' ');
  Serial.println(unidad);
}

void imprimirResultados(float distanciaParada) {
  float t12 = (t2 - t1) / 1000000.0;  // s
  float t23 = (t3 - t2) / 1000000.0;  // s

  float vm1 = D12 / t12;
  float vm2 = D23 / t23;
  float a = (vm2 - vm1) / ((t12 + t23) / 2.0);
  float v0 = vm1 - a * t12 / 2.0;
  float v2 = vm1 + a * t12 / 2.0;
  float vf = vm2 + a * t23 / 2.0;
  float aTeo = G * sin(anguloGrados * PI / 180.0);
  float friccion = a - aTeo;
  float difPct = (aTeo > 0.001) ? fabs(friccion) / aTeo * 100.0 : 0.0;

  Serial.println();
  Serial.println(F("========== RESULTADOS =========="));
  imprimirLinea(F("Intervalo Tramo 1 (t12) : "), t12, 4, F("s"));
  imprimirLinea(F("Intervalo Tramo 2 (t23) : "), t23, 4, F("s"));
  imprimirLinea(F("Velocidad media Tramo 1 (vm1) : "), vm1, 3, F("m/s"));
  imprimirLinea(F("Velocidad media Tramo 2 (vm2) : "), vm2, 3, F("m/s"));
  imprimirLinea(F("Velocidad inicial en S1 (v0)  : "), v0, 3, F("m/s"));
  imprimirLinea(F("Velocidad en S2         (v2)  : "), v2, 3, F("m/s"));
  imprimirLinea(F("Velocidad final en S3   (vf)  : "), vf, 3, F("m/s"));
  imprimirLinea(F("Aceleracion experimental (a)  : "), a, 3, F("m/s2"));
  imprimirLinea(F("Aceleracion teorica sin friccion : "), aTeo, 3, F("m/s2"));
  imprimirLinea(F("Efecto de friccion (a_exp-a_teo) : "), friccion, 3, F("m/s2"));
  imprimirLinea(F("Diferencia porcentual            : "), difPct, 2, F("%"));
  if (distanciaParada < 0) {
    Serial.println(F("Distancia de parada       : 0.0 cm (sin eco)"));
  } else {
    imprimirLinea(F("Distancia de parada       : "), distanciaParada, 1, F("cm"));
  }
  Serial.println(F("================================"));
}

// ---------- Comandos por USB ----------
void leerComandos() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r' || c == ' ') continue;
    if (c >= 'a' && c <= 'z') c = c - 'a' + 'A';

    if (c >= '0' && c <= '4') ponerMotores(c - '0');
    else if (c == 'A' || c == 'B' || c == 'C') ponerAngulo(c);
    else if (c == 'E') imprimirEstado();
    else if (c == 'R') reiniciarPrueba(true);
    else {
      Serial.print(F("Comando no reconocido: "));
      Serial.println(c);
    }
  }
}

// ---------- Programa principal ----------
void setup() {
  Serial.begin(9600);

  pinMode(PIN_ENA, OUTPUT); pinMode(PIN_IN1, OUTPUT); pinMode(PIN_IN2, OUTPUT);
  pinMode(PIN_ENB, OUTPUT); pinMode(PIN_IN3, OUTPUT); pinMode(PIN_IN4, OUTPUT);
  pinMode(PIN_IR1, INPUT); pinMode(PIN_IR2, INPUT); pinMode(PIN_IR3, INPUT);
  pinMode(PIN_TRIG, OUTPUT); pinMode(PIN_ECHO, INPUT);

  if (USAR_SERVO) servoRampa.attach(PIN_SERVO);

  Serial.println(F("MRUV Lab listo (9600 baud)."));
  ponerMotores(0);
  ponerAngulo('C');
  reiniciarPrueba(true);
}

void loop() {
  leerComandos();
  unsigned long ahora = micros();

  switch (estado) {
    case ESPERANDO_IR1:
      if (!irDetecta(PIN_IR1)) {
        ir1EstuvoLibre = true;
      } else if (ir1EstuvoLibre) {
        t1 = ahora;
        estado = ESPERANDO_IR2;
        Serial.println(F(">>> PRUEBA INICIADA"));
      }
      break;

    case ESPERANDO_IR2:
      if (irDetecta(PIN_IR2)) {
        t2 = ahora;
        estado = ESPERANDO_IR3;
        Serial.println(F("Sensor IR 2 detectado"));
      } else if ((ahora - t1) / 1000UL > TIEMPO_MAX_TRAMO_MS) {
        Serial.println(F("Prueba cancelada: el carrito no llego a IR2."));
        reiniciarPrueba(true);
      }
      break;

    case ESPERANDO_IR3:
      if (irDetecta(PIN_IR3)) {
        t3 = ahora;
        estado = ESPERANDO_PARADA;
        inicioParada = millis();
        ultimoCambio = millis();
        ultimaDistancia = -1;
        Serial.println(F("Sensor IR 3 detectado"));
      } else if ((ahora - t2) / 1000UL > TIEMPO_MAX_TRAMO_MS) {
        Serial.println(F("Prueba cancelada: el carrito no llego a IR3."));
        reiniciarPrueba(true);
      }
      break;

    case ESPERANDO_PARADA: {
      // Mide cada 60 ms; el carrito está parado si la distancia
      // no cambia más de 0.5 cm durante 400 ms (o pasan 3 s).
      static unsigned long ultimaMedida = 0;
      if (millis() - ultimaMedida >= 60) {
        ultimaMedida = millis();
        float d = medirDistanciaCm();
        if (d > 0 && (ultimaDistancia < 0 || fabs(d - ultimaDistancia) > 0.5)) {
          ultimaDistancia = d;
          ultimoCambio = millis();
        }
        bool quieto = ultimaDistancia > 0 && millis() - ultimoCambio >= 400;
        bool tiempoAgotado = millis() - inicioParada >= 3000;
        if (quieto || tiempoAgotado) {
          imprimirResultados(ultimaDistancia);
          reiniciarPrueba(false);
        }
      }
      break;
    }
  }
}
