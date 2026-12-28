# Flexo

Enciende el flexo cuando estudias y apágalo cuando paras. Flexo cuenta tus horas de estudio.

## Cómo funciona

Pensada para el móvil: la instalas, la abres al ponerte a estudiar y dejas el móvil en la mesa.

- **Un botón grande.** Hay que mantenerlo pulsado un momento para encender o apagar, así no se activa sin querer. Al encender, toda la pantalla se ilumina como un flexo.
- **Reposo.** Tras 30 s sin tocar, la pantalla se queda casi negra con el reloj (ahorra batería) y no se apaga mientras el flexo está encendido.
- **Mis horas:**
  - **Día:** total, una línea de 24 h con los bloques de estudio y la lista de sesiones, de solo lectura.
  - **Semana:** barras de los últimos 7 días, media y comparación con la semana anterior.
  - **Hábitos:** días seguidos, días con estudio y a qué hora sueles estudiar.

## Reglas: Flexo cuenta lo que estudias, ni más ni menos

- Las horas no se pueden añadir, editar ni borrar a mano.
- Si sales de la app más de 10 min con el flexo encendido, se apaga solo y cuenta hasta el momento en que saliste. Si vuelves antes, no pierdes nada.
- Cada 50 min pregunta «¿Sigues estudiando?». Si no respondes en 5 min, se apaga y cuenta hasta la pregunta.
- Las sesiones de menos de 1 min no se guardan.
- El día empieza a las 04:00, y una sesión que cruza esa hora se reparte entre los dos días.
- Las sesiones que se apagaron solas lo indican en la lista.
- Los datos se quedan en el dispositivo.

## Fuera de la v0

Objetivo diario, asignaturas, pomodoro, exportar y sincronizar entre dispositivos. Todos los ajustes de las reglas están al principio de `app.js`.

## Cómo se usa

Es una web app (HTML, CSS y JS sin dependencias ni compilación). Se instala desde el navegador como una app:
- en el móvil, con «Añadir a pantalla de inicio»;
- en el PC, con el icono de instalar de la barra de direcciones.

Funciona sin conexión y guarda los datos en el propio navegador (`localStorage`).

Para probarla en local, sirve la carpeta con cualquier servidor estático:

```
py -m http.server 8140
```

La instalación y el modo sin conexión necesitan HTTPS (por ejemplo, GitHub Pages). Al publicar cambios, sube `CACHE` en `sw.js`.

## Archivos

- `index.html`: estructura.
- `style.css`: aspecto de la pantalla apagada y la encendida.
- `app.js`: sesiones, reglas y estadísticas.
- `sw.js`: caché para usarla sin conexión.
- `manifest.webmanifest`: datos para instalarla.
- `icon.svg`: el icono.
