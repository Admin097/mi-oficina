#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

import { loadConfig } from './config.js';
import { createHttpServer } from './http.js';
import { Office } from './office.js';

async function main() {
  const config = loadConfig(process.env);
  const office = new Office({ config, logger: console }).init();
  const server = createHttpServer({ office, config, logger: console });

  server.on('error', (err) => {
    if (err?.code === 'EADDRINUSE') {
      console.error(`[oficina] El puerto ${config.port} ya está en uso. Detén la otra instancia o usa PORT=otro_puerto npm start.`);
    } else {
      console.error(`[oficina] No se pudo iniciar el servidor: ${err?.message || err}`);
    }
    process.exit(1);
  });

  server.listen(config.port, config.host, () => {
    const port = server.address().port;
    console.log('');
    console.log('  🏢  Mi Oficina');
    console.log(`  ➜  Abre en tu celular:  http://127.0.0.1:${port}`);
    console.log(`  ➜  Escuchando solo en:  http://${config.host}:${port}`);
    console.log(`  📁  Los agentes trabajan en: ${config.workspaceDir}`);
    console.log(`  💾  Datos y chat: ${config.dataDir}`);
    console.log('');
    console.log('  Los modelos y credenciales se gestionan con OpenCode (opencode auth login).');
    if (!fs.existsSync(path.join(config.distDir, 'index.html'))) {
      console.warn('  ⚠️  Falta compilar la interfaz. Ejecuta: npm run build');
    }
    console.log('  Pulsa Ctrl+C para detener.');
    console.log('');
    server.warmModels?.().catch(() => {});
  });

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    console.log(`\n[oficina] Cerrando (${signal})…`);
    const force = setTimeout(() => process.exit(0), 5000);
    force.unref?.();
    try {
      server.closeSse?.();
      server.close();
      await office.shutdown();
    } catch (err) {
      console.error(`[oficina] Error al cerrar: ${err?.message || err}`);
    }
    clearTimeout(force);
    process.exit(0);
  };
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

main().catch((err) => {
  console.error(`[oficina] Error fatal: ${err?.message || err}`);
  process.exit(1);
});
