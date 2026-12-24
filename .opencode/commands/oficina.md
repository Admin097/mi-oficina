---
description: Arranca Mi Oficina en segundo plano y muestra la dirección para abrirla en el celular
---

!`sh -c 'for d in "${MI_OFICINA_HOME:-}" "$PWD" "$PWD/mi-oficina" "${HOME:-}/mi-oficina"; do if [ -n "$d" ] && [ -f "$d/.opencode/scripts/oficina-bg.mjs" ]; then exec node "$d/.opencode/scripts/oficina-bg.mjs" start; fi; done; echo "No encontré la carpeta de Mi Oficina. Abre OpenCode desde la carpeta del proyecto o define MI_OFICINA_HOME con su ruta (por ejemplo: export MI_OFICINA_HOME=$HOME/mi-oficina)."'`

Muestra al usuario, tal cual y sin resumir, la salida del bloque anterior (incluida la dirección http://127.0.0.1:...). No ejecutes ningún otro comando ni añadas nada que no esté en esa salida.
