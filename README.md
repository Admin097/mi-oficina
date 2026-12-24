# Mi Oficina

Tu oficina 3D en el celular. Tú eres el jefe y tres empleados —**Programador**, **Revisor** y **Tester**— trabajan para ti usando [OpenCode](https://opencode.ai) con el proveedor y el modelo que tú elijas.

- Una sola habitación low-poly, bonita y cálida: suelo de madera, ventana con vistas, plantas, sofá, gato dormido y cuatro escritorios (tres de agentes y el tuyo).
- Pensada **solo para celular** y **solo en 3D**: se adapta en vertical y en horizontal sin recargar ni perder la conversación.
- Toca a un empleado en la escena (o en la fila de arriba) para darle una orden, ver su estado y leer su respuesta. También puedes dar una orden a **todo el equipo**.
- **Cada empleado trabaja en su propia copia del proyecto** (un *git worktree* distinto, con su propia rama) y la oficina junta los cambios de uno en uno en la rama principal. Si dos empleados tocan el mismo archivo y hay conflicto, no se pisa nada: se guarda una rama de respaldo y se avisa del error.
- En una orden de equipo, **Programador trabaja primero**; **Revisor y Tester esperan** a que Programador termine, reciben sus cambios y luego pueden trabajar a la vez, cada uno en su copia.
- **Si el mismo error de compilación ocurre 3 veces**, la tarea se detiene: Tester avisa en la oficina (señal visible sobre él y mensaje en el chat con el error y lo ya intentado) y **todo queda en pausa** hasta que tú des una nueva orden. Mientras tanto no se reintenta nada.
- La oficina se actualiza **en tiempo real** (SSE), sin recargar: si se corta la conexión o vuelves a la app, se reconecta sola y recupera lo ocurrido sin duplicar mensajes.
- El servidor escucha **solo en `127.0.0.1`** y está protegido contra peticiones de otras páginas web.
- **Mi Oficina nunca lee, pide ni guarda claves de API.** OpenCode gestiona tus credenciales con `opencode auth login`.

> Inspirada en la idea de [AgentSystemLabs/agent-office](https://github.com/AgentSystemLabs/agent-office), con código, escena 3D, interfaz y diseño originales.

## Lo que ya viene compilado

El repositorio incluye `dist/` (la interfaz ya compilada) y el servidor no tiene dependencias externas: solo necesita **Node.js 20.19 o superior** y **git**. Para usarla en el celular **no hace falta `npm install`**.

## Puesta en marcha en Termux (Android)

Los siguientes pasos se ejecutan en Termux, dentro de Debian con `proot-distro`. Si ya tienes Node 20+, OpenCode y este repositorio, salta al paso 5.

```bash
# 1. Debian en Termux (si aún no lo tienes)
pkg update && pkg install proot-distro
proot-distro install debian
proot-distro login debian

# 2. Dentro de Debian: herramientas básicas y Node.js 20
apt update
apt install -y curl git ca-certificates
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
node -v   # debe ser v20.19.0 o superior
git --version

# 3. Clonar el repositorio privado (con tu sesión de GitHub ya iniciada con gh)
apt install -y gh
gh auth login
gh repo clone Admin097/mi-oficina
cd mi-oficina

# 4. Instalar OpenCode y conectar tu proveedor
curl -fsSL https://opencode.ai/install | bash
# si «opencode» no queda en el PATH, añade ~/.opencode/bin o ~/.local/bin a tu PATH
opencode --version
opencode auth login      # aquí eliges proveedor e introduces tu clave; la guarda OpenCode
opencode models          # comprueba que aparecen modelos disponibles
```

### Arrancar la oficina

```bash
cd ~/mi-oficina        # o la ruta donde clonaste el repositorio
npm start
```

Verás algo así:

```text
  🏢  Mi Oficina
  ➜  Abre en tu celular:  http://127.0.0.1:4317
  ➜  Escuchando solo en:  http://127.0.0.1:4317
  📁  Los agentes trabajan en: /root/mi-oficina/workspace
  💾  Datos y chat: /root/mi-oficina/data
```

Abre **`http://127.0.0.1:4317`** en el navegador de tu celular (Chrome, Firefox, Samsung Internet…). Deja `npm start` abierto en Termux mientras uses la oficina. Para detenerla, pulsa `Ctrl+C` en Termux.

Si el puerto `4317` está ocupado:

```bash
PORT=8080 npm start     # y abre http://127.0.0.1:8080
```

> **Importante:** el servidor solo acepta conexiones desde el propio dispositivo (`127.0.0.1`/`localhost`). No lo expone a tu red Wi-Fi ni a Internet a propósito, para que nadie más pueda dar órdenes a tus agentes. No uses túneles ni proxies inversos para saltarte esta protección.

### Arrancar y parar desde OpenCode: `/oficina` y `/oficina-parar`

El repositorio incluye dos comandos personalizados de OpenCode (en `.opencode/commands/`):

- **`/oficina`**: arranca el servidor de Mi Oficina **en segundo plano** (no bloquea la sesión de OpenCode) y te dice la dirección para abrirla en el navegador del celular. Si ya estaba arrancada con `/oficina`, no arranca otra: te recuerda la dirección. Si el puerto `4317` está ocupado por otro programa, elige el siguiente libre (4318, 4319…).
- **`/oficina-parar`**: detiene el servidor que arrancó `/oficina` y confirma que el proceso terminó y el puerto quedó libre.

Para usarlos, abre OpenCode dentro de la carpeta del proyecto (o define `MI_OFICINA_HOME` con su ruta) y escribe:

```text
/oficina
```

Verás la dirección, por ejemplo `http://127.0.0.1:4317`; ábrela en el navegador del celular. Cuando termines:

```text
/oficina-parar
```

Detalles útiles:

- El servidor en segundo plano guarda su PID y su puerto en `data/oficina-bg.json`, y su registro en `data/oficina.log` (ambos dentro de `data/`, que git ignora).
- Si quieres usar `/oficina` y `/oficina-parar` desde **cualquier** carpeta, copia los comandos a tu configuración global de OpenCode:

  ```bash
  mkdir -p ~/.config/opencode/commands
  cp .opencode/commands/oficina.md .opencode/commands/oficina-parar.md ~/.config/opencode/commands/
  ```

  Con OpenCode abierto en otra carpeta, indica dónde está Mi Oficina con `export MI_OFICINA_HOME=~/mi-oficina` (si lo clonaste en `~/mi-oficina`, se encuentra solo).
- `/oficina-parar` solo cierra el servidor arrancado con `/oficina`. Si arrancaste la oficina a mano con `npm start`, detenla con `Ctrl+C` en esa terminal.
- Si prefieres fijar el puerto, exporta `PORT` antes (por ejemplo `PORT=8080`); si ese puerto está ocupado, `/oficina` te avisa y no arranca nada.

### Consejos para el navegador del celular

- Gira el teléfono en cualquier momento: la escena y el chat se recolocan solos (vertical: chat abajo; horizontal: chat a la derecha) y no se pierde nada de lo escrito ni de la conversación.
- En Chrome puedes usar **«Añadir a pantalla de inicio»** para abrirla como app (incluye manifest e iconos PNG).
- El botón de la cámara arriba a la derecha de la escena recentra la vista. Arrastra con un dedo para mirar la oficina desde otro ángulo; pellizca para acercar o alejar.
- Toca a un empleado en la escena 3D o su ficha en la fila superior para seleccionarlo.
- No hace falta recargar ni tirar de la pantalla para ver cambios: la oficina se actualiza sola en tiempo real. Si bloqueas el celular y vuelves, la conexión se restablece y recupera lo que pasó mientras tanto.

## Cómo se usa

1. **Elige a quién hablas**: `Equipo`, `Programador`, `Revisor` o `Tester`. Tocar a un personaje en la escena también lo selecciona.
2. **Escribe la orden** y pulsa enviar (o `Enter`; `Mayús+Enter` añade otra línea).
   - Orden directa a un empleado: se pone en cola para ese empleado.
   - Orden a `Equipo`: se encola para los tres. Primero trabaja Programador en su copia; Revisor y Tester esperan a que termine, se ponen al día con sus cambios y luego trabajan en paralelo, cada uno en su copia.
3. **Mira el estado** en la ficha, en la etiqueta flotante sobre el personaje y en su monitor:
   - `Libre` (verde): no tiene trabajo.
   - `Trabajando` (ámbar): está ejecutando una orden. Si dice «espera a Programador», está en cola hasta que Programador acabe.
   - `Terminado` (azul): su última orden acabó bien. Puedes pulsar **Listo** para volver a `Libre`.
   - `Error` (rojo): su última orden falló; el motivo aparece en el chat y en el detalle.
4. **Detener**: con un empleado seleccionado y trabajando, pulsa **Detener** para cancelar su tarea activa y sus órdenes pendientes. El resto del equipo sigue con lo suyo si puede.
5. **Modelo por empleado**: pulsa la pastilla `Modelo` (o el botón de modelo en la cabecera del chat) para elegir qué modelo de OpenCode usará ese empleado. `Automático` usa el modelo por defecto de OpenCode. Si cambias de modelo, ese empleado abre una sesión nueva de OpenCode (el chat de la oficina se conserva).
6. **Cuando salte la alerta de compilación**: verás a Tester con una señal roja de aviso en el 3D, una pancarta arriba del chat y un mensaje con el error y los intentos. La oficina queda en pausa. Para responder, escribe y envía una nueva orden (por ejemplo «revisa el error de tipos y vuelve a intentarlo»). Esa orden levanta la pausa y quita el aviso; lo que estaba pendiente de esa misma orden se descarta y no se reintenta solo.

Los borradores de tus órdenes se guardan por canal en el navegador, y tus preferencias de canal y avisos también.

## Cómo trabajan los agentes (en palabras sencillas)

### Cada empleado tiene su propia copia

Imagina que el proyecto es un cuaderno. En vez de que los tres escriban en el mismo cuaderno a la vez, la oficina le da a cada uno **una fotocopia propia** (un *git worktree* en `data/worktrees/<agente>` con su rama `oficina/<agente>`). Cada uno trabaja tranquilo en su copia sin pisar a los demás. Cuando termina, la oficina **pasa sus cambios al cuaderno original** (la rama principal del proyecto, normalmente `main`), **de uno en uno**. Antes de empezar una tarea nueva, la copia de ese empleado se pone al día con lo último del cuaderno original.

Si dos cambiaron el mismo trozo y git no sabe juntarlo, la oficina **no fuerza nada**: deshace ese intento, guarda los cambios del empleado en una rama de respaldo (`oficina/respaldo-...`), lo deja limpio para la próxima tarea y te avisa del error en el chat. Si una tarea falla o la detienes, sus cambios a medias se tiran y no llegan al proyecto.

### Revisor y Tester esperan a Programador

En una orden al equipo, Programador arranca primero. Revisor y Tester **no empiezan** mientras Programador tenga una tarea activa o pendiente: en sus fichas verás «espera a Programador». Cuando Programador termina y sus cambios ya están integrados, Revisor y Tester actualizan sus copias y pueden trabajar a la vez, cada uno en la suya. Sus cambios se integran después, también de uno en uno.

### La regla de los 3 errores de compilación

Si un agente se topa con el mismo error de compilación **3 veces** (mismo mensaje; solo cambian detalles como la línea o la columna), la oficina hace lo siguiente:

1. Detiene al agente y **descarta sus cambios a medias** para no dejar la copia sucia.
2. Pone al agente en `Error` y a **Tester** en estado de alerta: sobre su escritorio aparece una señal roja con luz intermitente, y en el chat sale un mensaje de Tester con el error y la lista de lo que se intentó.
3. **Pausa toda la oficina**: las demás tareas no arrancan y se descartan las pendientes de esa misma orden. No se reintenta nada automáticamente.
4. Espera tu orden. Cuando envías una orden nueva, la pausa se levanta, el aviso desaparece y el trabajo continúa con lo que tú decidas.

### Tiempo real sin recargar

La pantalla no pregunta cada segundo: el servidor mantiene una conexión abierta (SSE en `/api/events`) y empuja el estado completo cada vez que algo cambia, con un número de versión. Si la conexión se corta, o si vuelves a la app después de tenerla en segundo plano, se reconecta sola con esperas crecientes y recibe de nuevo el estado completo. Los mensajes llevan identificador, así que nunca se duplican.

## Configuración

Variables de entorno opcionales al arrancar:

| Variable | Valor por defecto | Descripción |
| --- | --- | --- |
| `PORT` | `4317` | Puerto local (siempre en `127.0.0.1`). |
| `MI_OFICINA_DATA_DIR` | `./data` | Datos de la oficina: `state.json` (chat, estados, modelos, sesiones y pausa) y las copias de trabajo (`worktrees/`). |
| `MI_OFICINA_WORKSPACE` | `./workspace` | Proyecto base (repositorio git) sobre el que trabajan los agentes. |
| `MI_OFICINA_OPENCODE` | `opencode` | Ruta o nombre del ejecutable de OpenCode. |
| `MI_OFICINA_TASK_TIMEOUT_MS` | `600000` (10 min) | Tiempo máximo por orden. |

Ejemplo para trabajar sobre otro proyecto que ya sea un repositorio git:

```bash
MI_OFICINA_WORKSPACE="$HOME/proyectos/mi-app" npm start
```

### Dónde trabajan los agentes

- El proyecto base vive en `./workspace` (ignorado por git salvo `.gitkeep`). Si esa carpeta no es un repositorio git, la oficina crea uno con rama `main` y un commit inicial vacío. Si apuntas `MI_OFICINA_WORKSPACE` a otro proyecto, debe estar en una rama (no en *HEAD* separado); si es un repo existente, la oficina usa su rama actual como rama principal.
- Las copias de cada empleado se crean como *git worktrees* en `./data/worktrees/programador`, `./data/worktrees/revisor` y `./data/worktrees/tester`, cada una en su rama `oficina/<agente>`. No edites esas carpetas a mano.
- Cada agente mantiene su propia sesión de OpenCode por empleado (se guarda solo el identificador de sesión). OpenCode se ejecuta en modo no interactivo con `--format json`, `--auto` y `--standalone`; si has elegido modelo, con `--model <proveedor/modelo>`.
- Los commits que hacen los agentes y las integraciones usan una identidad git propia de la oficina (`Mi Oficina <mi-oficina@localhost>`) para no depender de que tengas configurado tu nombre en git.

### Proveedores y claves

- Conecta tus proveedores **solo con OpenCode**: `opencode auth login`. Las credenciales quedan en la configuración de OpenCode, fuera de Mi Oficina.
- La lista de modelos del selector sale de `opencode models`; el botón **Actualizar** vuelve a consultarla.
- Mi Oficina no tiene archivo `.env`, no pide claves en la interfaz y filtra cualquier mensaje de error que OpenCode devuelva con aspecto de credencial antes de mostrarlo o guardarlo.

### Probar la alerta de compilación sin gastar créditos

El repositorio incluye un OpenCode falso para pruebas. Para ver la regla de los 3 errores en la oficina real:

```bash
mkdir -p /tmp/oficina-fake
cat > /tmp/oficina-fake/opencode <<'EOF'
#!/bin/sh
export FAKE_OPENCODE_DIR=/tmp/oficina-fake
exec node "$HOME/mi-oficina/test/fixtures/fake-opencode.cjs" "$@"
EOF
chmod +x /tmp/oficina-fake/opencode
MI_OFICINA_OPENCODE=/tmp/oficina-fake/opencode npm start
```

Abre la oficina y envía a Programador una orden que contenga `COMPILA_FALLA`. Verás cómo se detiene al tercer error, cómo Tester avisa en el 3D y en el chat, y cómo todo queda en pausa hasta que envíes otra orden.

## Seguridad

- Escucha exclusivamente en `127.0.0.1`; no hay opción para cambiarlo.
- Comprueba `Host` (`127.0.0.1:<puerto>` o `localhost:<puerto>`) para bloquear *DNS rebinding*.
- Todas las mutaciones (`POST`/`PATCH`) exigen:
  - `Origin` exactamente igual al origen local,
  - `Sec-Fetch-Site` de mismo origen si el navegador lo envía,
  - token aleatorio por arranque en `X-Oficina-Token`, obtenido de `/api/session`,
  - `Content-Type: application/json` y cuerpo JSON con tamaño limitado.
- Sin CORS, con cabeceras `CSP` (`connect-src 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `Cross-Origin-Resource-Policy: same-origin`. La conexión SSE (`/api/events`) también valida `Origin`/`Host`.
- `data/state.json` se guarda con permisos `0600` (en sistemas de archivos que lo permitan).
- Las respuestas de los agentes se muestran como texto enriquecido seguro (nunca se interpreta HTML crudo).

## Datos y persistencia

- `data/state.json` guarda el chat por canal, el estado de cada agente, el modelo elegido, los identificadores de sesión y, si la oficina quedó en pausa, la alerta de compilación. Si reinicias el servidor, el chat sigue ahí, la pausa se mantiene y las tareas que estaban en marcha se marcan como interrumpidas.
- `data/worktrees/` contiene las copias de trabajo de los agentes y `workspace/` el proyecto base.
- `data/` y `workspace/` están en `.gitignore`.
- Los límites actuales: 4000 caracteres por orden, 24 tareas en cola, 700 mensajes guardados (175 por canal) y 10 minutos por orden.

## Desarrollo

Requisitos: Node.js 20.19+ y git (para compilar y probar).

```bash
npm install          # solo para desarrollar/compilar; en /sdcard puede fallar por los symlinks de node_modules
npm run build        # genera dist/ con Vite
npm test             # 15 pruebas con un OpenCode falso, sin gastar créditos
npm run check        # pruebas + build
npm run go           # build y arranque
```

> En Termux, si el repositorio está en `/sdcard` o `/mnt/sdcard`, `npm install` puede fallar al crear enlaces simbólicos. Para usar la app no lo necesitas: `npm start` sirve el `dist/` ya compilado. Si quieres recompilar, copia el proyecto a una carpeta nativa de Linux (por ejemplo `~/mi-oficina`) y ejecuta allí `npm install`.

Estructura:

```text
mi-oficina/
├── dist/                  interfaz compilada (se sirve tal cual)
├── public/                iconos (SVG y PNG), manifest de la PWA
├── server/                servidor HTTP nativo de Node (sin dependencias)
│   ├── compile-errors.js  detección y normalización de errores de compilación
│   ├── config.js          configuración y valores por defecto
│   ├── http.js            API, SSE, estáticos, CSP y validaciones
│   ├── index.js           arranque y cierre ordenado
│   ├── office.js          estado, cola, esperas, pausa/alerta, SSE y persistencia
│   ├── opencode.js        invocación de `opencode run/models` y lectura en streaming
│   ├── security.js        Host, Origin, token y cabeceras
│   └── worktrees.js       copias por agente (git worktree), fusión serial y respaldos
├── shared/office-config.js configuración común de agentes y límites
├── src/
│   ├── App.jsx            estado global, cliente SSE y acciones
│   ├── api.js             cliente de la API con renovación de token
│   ├── components/        escena (contenedor), chat, alertas, selector de modelo, iconos
│   ├── office/            escena 3D: sala, personajes, plantas, adornos, texturas
│   └── styles.css         diseño móvil vertical/horizontal
├── test/                  pruebas de integración (Node test runner + OpenCode falso)
└── workspace/             proyecto base de los agentes (git)
```

### Cómo funciona por dentro

- **Un agente, una tarea**: cada empleado ejecuta como máximo una orden a la vez; las demás esperan en una cola. Una orden de equipo crea tres tareas con el mismo `orderId`. El planificador impide que Revisor o Tester arranquen mientras Programador tenga una tarea activa o pendiente; cuando Programador termina, cada worktree se pone al día antes de empezar.
- **Worktrees y fusión serial** en `server/worktrees.js`: cada agente tiene una copia en `data/worktrees/<agente>` con rama `oficina/<agente>`. Al terminar, los cambios se confirman en su rama y se integran con `git merge --no-ff` en la rama principal, de uno en uno (serializado con una cola interna). Un conflicto hace `merge --abort`, deja la rama del agente respaldada y se reporta como error. Los descartes y cancelaciones limpian la copia (`reset --hard` + `clean -fdx`) y respaldan commits sin integrar.
- **Errores de compilación** en `server/compile-errors.js`: se detectan en la salida en streaming de OpenCode (por ejemplo `error TS2322: ...` o errores de `npm run build`), se normalizan (sin rutas, líneas ni columnas) y se cuentan. Al tercero idéntico se aborta el proceso hijo, se descarta la copia, se publica la alerta en Tester, se pausa la oficina y se descartan las tareas pendientes de la misma orden.
- **OpenCode** se lanza como proceso hijo en su propio grupo; al detener una orden se envía `SIGTERM` al grupo y `SIGKILL` si no termina. Los eventos JSONL se leen en streaming y se guarda el texto y el `sessionID`; los errores con aspecto de secreto se redactan.
- **Tiempo real**: `GET /api/events` es un SSE que manda el estado completo en cada cambio (`event: state`, con `id: <arranque>:<versión>`). El cliente reemplaza por versión, deduplica mensajes por id y solo reconecta si la conexión falla o al volver a la app (en segundo plano cierra el SSE para no gastar batería).
- **Escena 3D** con Three.js: geometría low-poly generada por código, texturas dibujadas en canvas (suelo, alfombra, cielo, pantallas, etiquetas) y cero recursos externos. La cámara se ajusta al aspecto del contenedor y se recoloca al girar; si el rendimiento baja, reduce automáticamente la resolución de render.

## Pruebas

```bash
npm test
```

Las pruebas usan `test/fixtures/fake-opencode.cjs` (un OpenCode simulado) y comprueban, entre otras cosas: orden directa, cadena de equipo con espera real a Programador y paralelismo de Revisor y Tester en copias distintas, fusión serial sin pisarse, conflicto con rama de respaldo, regla de los 3 errores con pausa persistente y respuesta del jefe (también cuando el fallo es de Tester), descarte de copias sucias, cancelación, SSE en vivo y reconexión con estado completo, listado y cambio de modelos, redacción de secretos en errores, persistencia tras reiniciar, protección CSRF/Host/Origin y tiempos de espera.

## Solución de problemas

- **«No se pudo conectar con el servidor»**: confirma que `npm start` sigue abierto en Termux y que abres `http://127.0.0.1:PUERTO`, no `https` ni una IP de la red. La oficina se reconecta sola cuando el servidor vuelve.
- **«No se pudieron consultar los modelos»**: ejecuta `opencode auth login` y `opencode models` en la misma sesión de Debian/Termux; después pulsa **Actualizar** en el selector de modelo.
- **El agente falla al arrancar**: comprueba `opencode --version` y que el comando esté en el `PATH`; también puedes indicar la ruta con `MI_OFICINA_OPENCODE=/ruta/a/opencode npm start`.
- **Error de git o conflicto al integrar**: lee el mensaje del chat. Si hubo conflicto, los cambios del agente quedaron en una rama `oficina/respaldo-...`; puedes revisarla con `git -C workspace log oficina/respaldo-...` y mezclarla a mano cuando quieras. La oficina sigue funcionando con la rama principal tal como estaba.
- **La oficina está en pausa y no avanza**: es la alerta de compilación. Revisa el error en la pancarta o el mensaje de Tester y envía una nueva orden; no hace falta reiniciar.
- **No se ve el 3D**: activa WebGL en el navegador o prueba con Chrome actualizado; la app avisa con un mensaje si no puede crear el contexto WebGL.
- **El puerto está ocupado**: usa otro con `PORT=8080 npm start`.

## Créditos

- Idea de partida: [AgentSystemLabs/agent-office](https://github.com/AgentSystemLabs/agent-office).
- Hecha con [Three.js](https://threejs.org/), [React](https://react.dev/), [Vite](https://vite.dev/) y la tipografía [Nunito](https://fonts.google.com/specimen/Nunito) incluida en el propio paquete.
