/**
 * Configuración compartida entre el servidor y la interfaz.
 * No contiene claves ni credenciales: los proveedores viven en OpenCode.
 */

export const TEAM = 'team';

export const AGENTS = [
  {
    id: 'programador',
    name: 'Programador',
    shortName: 'Programador',
    initial: 'P',
    role: 'Código y archivos',
    color: '#3f7fd9',
    dark: '#285cab',
    soft: '#e7efff',
    desk: 'blue',
    description: 'Implementa y modifica el código del proyecto.',
    suggestions: [
      'Crea una calculadora web sencilla con HTML, CSS y JavaScript.',
      'Añade un archivo README con instrucciones claras para el proyecto.',
      'Corrige los errores que encuentres y explica qué cambiaste.',
    ],
  },
  {
    id: 'revisor',
    name: 'Revisor',
    shortName: 'Revisor',
    initial: 'R',
    role: 'Calidad y revisión',
    color: '#8758c8',
    dark: '#6236a0',
    soft: '#f1e9ff',
    desk: 'purple',
    description: 'Revisa el trabajo, detecta problemas y propone mejoras.',
    suggestions: [
      'Revisa el código del proyecto y dime qué problemas ves.',
      'Comprueba que la última tarea esté bien resuelta y corrige lo necesario.',
      'Revisa la estructura del proyecto y sugiere mejoras concretas.',
    ],
  },
  {
    id: 'tester',
    name: 'Tester',
    shortName: 'Tester',
    initial: 'T',
    role: 'Pruebas y verificación',
    color: '#e07c2e',
    dark: '#b35a16',
    soft: '#fff0e1',
    desk: 'orange',
    description: 'Prueba que todo funcione y añade o ejecuta tests.',
    suggestions: [
      'Ejecuta las pruebas del proyecto y cuéntame el resultado.',
      'Añade pruebas para la funcionalidad principal.',
      'Comprueba que la última tarea funciona de verdad y reporta fallos.',
    ],
  },
];

export const AGENT_IDS = AGENTS.map((agent) => agent.id);
export const AGENT_BY_ID = Object.fromEntries(AGENTS.map((agent) => [agent.id, agent]));
export const TEAM_ORDER = ['programador', 'revisor', 'tester'];
export const TARGETS = [TEAM, ...AGENT_IDS];
export const ORDER_CHANNELS = TARGETS;

export const MAX_ORDER_CHARS = 4000;
export const MAX_MESSAGE_CHARS = 24000;
export const MAX_MESSAGES = 700;
export const MAX_PENDING_TASKS = 24;

export const STATUS_LABELS = {
  libre: 'Libre',
  trabajando: 'Trabajando',
  terminado: 'Terminado',
  error: 'Error',
};

export const STATUS_COLORS = {
  libre: '#3d9970',
  trabajando: '#e39a1c',
  terminado: '#2f7f9e',
  error: '#cc4b3f',
};

export const ROLE_INSTRUCTIONS = {
  programador:
    'Eres el Programador del equipo. Tu responsabilidad es implementar y modificar el código y los archivos del proyecto.',
  revisor:
    'Eres el Revisor del equipo. Tu responsabilidad es revisar el código y los cambios del proyecto, detectar errores, corregirlos si hace falta y explicar con claridad lo que encontraste.',
  tester:
    'Eres el Tester del equipo. Tu responsabilidad es comprobar que el proyecto funciona, ejecutar o añadir pruebas cuando aporten valor y reportar resultados y fallos con claridad.',
};

export const ALLOWED_MUTATION_METHODS = ['POST', 'PATCH'];
