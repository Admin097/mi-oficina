# 🏢 Mi Oficina

Tu oficina 3D en el celular. Tú eres el jefe y tres empleados —**Programador**, **Revisor** y **Tester**— trabajan para ti usando [OpenCode](https://opencode.ai) con el proveedor y el modelo que tú elijas.

---

## 🚀 Prueba rápida (30 segundos)

```bash
# 1. Clona el repositorio
git clone https://github.com/Admin097/mi-oficina.git
cd mi-oficina

# 2. Instala dependencias y OpenCode (una sola vez)
npm install
curl -fsSL https://opencode.ai/install | bash
opencode auth login     # elige tu proveedor y modelo

# 3. Arranca la oficina
npm start

# 4. Abre en tu celular: http://127.0.0.1:4317
```

> No necesitas `npm install` si solo quieres usar la app: el `dist/` ya viene compilado. Solo ejecuta `npm start`.

---

## ✨ Características

| | |
|---|---|
| 🏠 **Oficina 3D low-poly** | Habitación cálida con suelo de madera, ventana, plantas, sofá, gato dormido y escritorios. Se adapta a vertical y horizontal. |
| 👥 **Tú eres el jefe** | Tres empleados con los que hablas: Programador, Revisor y Tester. Toca a uno en la escena o en la fila superior para seleccionarlo. |
| 💬 **Chat en tiempo real** | SSE sin recargar. La oficina se actualiza sola y recupera la conversación si se corta la conexión. |
| 📋 **Cada uno en su copia** | Cada empleado trabaja en su propio *git worktree*. La oficina junta los cambios de uno en uno en la rama principal. |
| 🔄 **Flujo ordenado** | En una orden al equipo, Programador trabaja primero; Revisor y Tester esperan y luego trabajan en paralelo. |
| 🛑 **Regla de los 3 errores** | Si el mismo error de compilación se repite 3 veces, la tarea se detiene, Tester avisa y todo queda en espera hasta que des una nueva orden. |
| 🔐 **Sin claves en el código** | Mi Oficina nunca lee ni guarda API keys. OpenCode gestiona tus credenciales con `opencode auth login`. |
| 📱 **Solo para celular** | Diseñada para naveadores móviles. Puedes añadirla a la pantalla de inicio como PWA. |

---

## 📱 Cómo usarla

1. **Elige con quién hablar**: `Equipo`, `Programador`, `Revisor` o `Tester`.
2. **Escribe la orden** y envía.
   - Orden a un empleado: se pone en cola para él.
   - Orden a `Equipo`: Programador trabaja primero, luego Revisor y Tester en paralelo, cada uno en su copia.
3. **Mira el estado**: `Libre` (verde), `Trabajando` (ámbar), `Terminado` (azul), `Error` (rojo).
4. **Cambia el modelo** por empleado con el selector de modelo.
5. **Detén órdenes** con el botón Detener si es necesario.

---

## 🛠️ Instalación completa (Termux / Android)

```bash
# 1. Debian en Termux
pkg update && pkg install proot-distro
proot-distro install debian
proot-distro login debian

# 2. Node.js 20 y git
apt update && apt install -y curl git ca-certificates nodejs

# 3. Clona el repositorio
apt install -y gh && gh auth login
gh repo clone Admin097/mi-oficina
cd mi-oficina

# 4. OpenCode
curl -fsSL https://opencode.ai/install | bash
opencode --version
opencode auth login
opencode models

# 5. Arranca
npm start
# Abre http://127.0.0.1:4317 en tu celular
```

---

## 🔒 Seguridad

- El servidor escucha **solo en `127.0.0.1`** (localhost). No se expone a tu red Wi-Fi.
- Protegido contra peticiones de otras páginas web (Host, Origin, token por arranque, CSP).
- Nunca se piden ni guardan claves de API en el código ni en la interfaz.

---

## 🧪 Desarrollo

```bash
npm install          # compilar (opcional para usar la app)
npm run build        # compilar frontend con Vite
npm test             # 18 pruebas con OpenCode falso (sin gastar créditos)
npm run check        # pruebas + build
npm run go           # build y arranque
```

---

## 📂 Estructura

```
mi-oficina/
├── dist/              interfaz compilada (servida directamente)
├── public/            iconos y manifest PWA
├── server/            servidor Node nativo (sin dependencias)
│   ├── index.js       arranque y cierre
│   ├── http.js        API REST, SSE, estáticos, seguridad
│   ├── office.js      estado, cola, worktrees, regla de 3 errores
│   ├── opencode.js    invocación de OpenCode y streaming
│   ├── worktrees.js   copias por agente y fusión serial
│   ├── compile-errors.js  detección de errores de compilación
│   ├── config.js      configuración y valores por defecto
│   └── security.js    Host, Origin, token, cabeceras de seguridad
├── shared/office-config.js    agentes, canales, límites, roles
├── src/               frontend React + Vite + Three.js
│   ├── App.jsx        estado global, cliente SSE, acciones
│   ├── api.js         cliente de la API con renovación de token
│   ├── components/    escena 3D, chat, alertas, selector de modelo
│   └── office/        escena 3D: sala, personajes, plantas, texturas
├── test/              pruebas de integración (OpenCode falso)
└── workspace/         proyecto base de los agentes (git)
```

---

## 🙌 Créditos

- Idea de partida: [AgentSystemLabs/agent-office](https://github.com/AgentSystemLabs/agent-office).
- Hecha con [Three.js](https://threejs.org/), [React](https://react.dev/), [Vite](https://vite.dev/) y [Nunito](https://fonts.google.com/specimen/Nunito).
- Código, escena 3D, interfaz y diseño originales.

---

¿Tienes sugerencias o encuentras un problema? Abre un [issue](https://github.com/Admin097/mi-oficina/issues) y cuéntanos.