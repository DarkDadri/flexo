# Flexo

Enciende el flexo cuando estudias y apágalo cuando paras. Flexo cuenta tus horas de estudio.

## Cómo funciona

Pensada para el móvil.

- **Un botón grande.** Pulsas al empezar a estudiar y la pantalla se ilumina como un flexo. Pulsas al terminar y se apaga.
- **Se guarda la hora de cada pulsación.** Cada par de pulsaciones forma una sesión. Puedes cerrar la app: el tiempo sigue contando hasta que vuelvas a pulsar.
- **Las horas no se pueden añadir ni cambiar a mano.**
- **El día empieza a las 04:00.** Una sesión que cruza esa hora se reparte entre los dos días.
- **Mis horas:**
  - **Día:** total, una línea de 24 h con los bloques de estudio y la lista de sesiones.
  - **Semana:** barras de los últimos 7 días, media y comparación con la semana anterior.
  - **Hábitos:** días seguidos, días con estudio y a qué hora sueles estudiar.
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
- `app.js`: botón, sesiones y estadísticas.
- `sw.js`: caché para usarla sin conexión.
- `manifest.webmanifest`: datos para instalarla.
- `icon.svg` y los `.png`: el icono (los PNG son para instalarla en Android e iPhone).
