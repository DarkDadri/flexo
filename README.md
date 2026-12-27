# Flexo

Enciende el flexo cuando estudias y apágalo cuando paras. Flexo cuenta tus horas de estudio.

## Idea (v0)

- Un botón grande en el centro de la pantalla, como el interruptor de un flexo.
  - **Apagado** (descanso): pantalla oscura.
  - **Encendido** (estudiando): la pantalla se ilumina y corre el contador de hoy.
- Cada pulsación guarda la hora exacta. Con dos pulsaciones se forma una sesión (inicio y fin).
- Un botón secundario abre las estadísticas:
  - **Hoy**: total y lista de sesiones.
  - **Semana**: barras de los últimos 7 días.
  - **Rutina**: a qué horas sueles estudiar (mapa de calor por franja horaria) y racha de días.

## Reglas

- El tiempo se calcula a partir de las marcas de hora, no de un contador: cerrar la app no pierde nada.
- El día empieza a las 04:00. Si estudias de 23:00 a 01:00, cuenta para el día anterior.
- Si una sesión pasa de 4 horas seguidas, la app pregunta si sigues estudiando.
- Puedes deshacer la última pulsación y editar o borrar una sesión.
- Los datos se quedan en el dispositivo.

## Fuera de la v0

Objetivo diario, asignaturas, pomodoro, exportar y sincronizar entre dispositivos.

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
- `app.js`: sesiones, estadísticas y edición.
- `sw.js`: caché para usarla sin conexión.
- `manifest.webmanifest`: datos para instalarla.
- `icon.svg`: el icono.
