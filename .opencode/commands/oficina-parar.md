---
description: Detiene el servidor de Mi Oficina arrancado con /oficina y confirma que quedó cerrado
---

!`sh -c 'for d in "${MI_OFICINA_HOME:-}" "$PWD" "$PWD/mi-oficina" "${HOME:-}/mi-oficina"; do if [ -n "$d" ] && [ -f "$d/.opencode/scripts/oficina-bg.mjs" ]; then exec node "$d/.opencode/scripts/oficina-bg.mjs" stop; fi; done; echo "No encontré la carpeta de Mi Oficina. Abre OpenCode desde la carpeta del proyecto o define MI_OFICINA_HOME con su ruta (por ejemplo: export MI_OFICINA_HOME=$HOME/mi-oficina)."'`

Muestra al usuario, tal cual y sin resumir, la salida del bloque anterior. No ejecutes ningún otro comando ni añadas nada que no esté en esa salida.
