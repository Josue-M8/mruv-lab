# MRUV Lab

Monitor web para estudiar el movimiento rectilíneo uniformemente variado (MRUV) en una rampa de 50 cm con Arduino Uno. La página se conecta al Arduino por USB desde el navegador (Web Serial).

**[Probar la demo](https://josue-m8.github.io/mruv-lab/)**: activa "Modo Simulación" y pulsa "Auto 3 pruebas". No necesitas Arduino.

## Capturas

Tomadas en modo simulación, sin Arduino.

![Panel con la rampa, los sensores y las pruebas](docs/img/panel.png)

![Reporte final con la gráfica de posición y tiempo](docs/img/reporte.png)

## Qué hace
- Controla los motores (velocidades 0 a 4) y la inclinación de la rampa (0°, 10° y 20°).
- Lee tres sensores infrarrojos (10, 25 y 40 cm) y un ultrasónico HC-SR04 al final.
- Muestra las fórmulas en vivo con los valores de cada prueba.
- Genera un reporte y exporta los datos a CSV.
- Incluye un modo simulación para usarla sin Arduino.

## Tecnologías
React 19, TypeScript, Vite, Tailwind CSS 4, Recharts y Arduino (C++).

## Cómo correrla
```
npm install
npm run dev
```
Usa Chrome o Edge: Web Serial no funciona en todos los navegadores. `npm run build:html` genera la app en un solo archivo HTML.

El código del Arduino está en `arduino/MRUV_Lab/MRUV_Lab.ino`. Revisa la sección CONFIGURACIÓN: los pines deben coincidir con tu cableado.

## Estado
El modo simulación funciona. Falta validarla con el montaje físico.
