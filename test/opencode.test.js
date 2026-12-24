import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { cleanErrorMessage, extractEventText, listModels, redactSecrets, runAgent } from '../server/opencode.js';
import { makeFakeBin } from './helpers.js';

function tempFake(fakeEnv = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-oficina-opencode-'));
  const info = makeFakeBin(tmp, fakeEnv);
  return { tmp, ...info };
}

test('runAgent interpreta la salida JSONL, conserva la sesión y pasa modelo y prompt', async () => {
  const { tmp, wrapper } = tempFake();
  try {
    const models = await listModels({ bin: wrapper, cwd: tmp });
    assert.deepEqual(models, ['proveedor/modelo-uno', 'proveedor/modelo-dos']);

    const result = await runAgent({
      bin: wrapper,
      cwd: tmp,
      model: 'proveedor/modelo-uno',
      sessionId: 'ses_previo_123456',
      prompt: 'Orden del jefe:\nHola',
      timeoutMs: 5000,
    });
    assert.equal(result.sessionId, 'ses_previo_123456');
    assert.match(result.text, /Modelo: proveedor\/modelo-uno/);
    assert.match(result.text, /Sesión: ses_previo_123456/);

    const second = await runAgent({ bin: wrapper, cwd: tmp, prompt: 'Orden del jefe:\nOtra', timeoutMs: 5000 });
    assert.match(second.sessionId, /^ses_fake_/);
    assert.match(second.text, /Modelo: automático/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('runAgent aplica el tiempo límite y limpia el proceso hijo', async () => {
  const { tmp, wrapper, fakeDir } = tempFake({ FAKE_DELAY_MS: '1500' });
  try {
    const started = Date.now();
    await assert.rejects(
      () => runAgent({ bin: wrapper, cwd: tmp, prompt: 'Orden del jefe:\nTarda', timeoutMs: 150 }),
      (err) => err.code === 'TIMEOUT' && /tiempo límite/.test(err.message),
    );
    assert.ok(Date.now() - started < 2500, 'el timeout debe dispararse pronto');
    assert.deepEqual(
      fs.readdirSync(fakeDir).filter((name) => name.startsWith('active-')),
      [],
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('extractEventText ve la salida de herramientas y onActivity permite abortar al detectar errores', async () => {
  const sample = {
    type: 'tool',
    sessionID: 'ses_123456',
    part: {
      id: 'prt_tool_1',
      type: 'tool',
      tool: 'bash',
      state: {
        status: 'completed',
        input: { command: 'npm run build' },
        output: "src/App.tsx(10,3): error TS2322: Type 'string' is not assignable to type 'number'.",
      },
    },
  };
  const extracted = extractEventText(sample);
  assert.match(extracted, /App\.tsx\(10,3\): error TS2322/);
  assert.equal(extracted.includes('prt_tool_1'), false, 'no debe mirar ids como errores');
  assert.equal(extracted.includes('npm run build'), false, 'no debe mirar las órdenes como salida');

  const { tmp, wrapper, fakeDir } = tempFake({ FAKE_DELAY_MS: '0', FAKE_COMPILE_GAP_MS: '30' });
  try {
    const controller = new AbortController();
    const activity = [];
    const started = Date.now();
    await assert.rejects(
      () =>
        runAgent({
          bin: wrapper,
          cwd: tmp,
          prompt: 'Orden del jefe:\nCOMPILA_FALLA',
          timeoutMs: 10_000,
          signal: controller.signal,
          onActivity: (text) => {
            activity.push(text);
            if (/error TS2322/.test(text)) controller.abort();
          },
        }),
      (err) => err.code === 'ABORTED',
    );
    assert.ok(Date.now() - started < 4000, 'abortar debe detener pronto el proceso');
    assert.ok(activity.some((text) => /error TS2322/.test(text)));
    assert.deepEqual(
      fs.readdirSync(fakeDir).filter((name) => name.startsWith('active-')),
      [],
      'el proceso hijo debe quedar cerrado',
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('errores claros si OpenCode no existe y redacción de credenciales', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mi-oficina-missing-'));
  try {
    const missing = path.join(tmp, 'no-existe-opencode');
    await assert.rejects(
      () => listModels({ bin: missing, cwd: tmp }),
      (err) => err.code === 'OPENCODE_NOT_FOUND' && /No se encontró el comando/.test(err.message),
    );
    await assert.rejects(
      () => runAgent({ bin: missing, cwd: tmp, prompt: 'hola', timeoutMs: 1000 }),
      (err) => err.code === 'OPENCODE_NOT_FOUND',
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const redacted = redactSecrets('fallo sk-abcdefghijklmnopqrstuvwxyz123456 Bearer abcdefghijklmnop api_key=secreto123');
  assert.equal(redacted.includes('sk-abcdefghijklmnop'), false);
  assert.equal(redacted.includes('abcdefghijklmnop'), false);
  assert.equal(redacted.includes('secreto123'), false);
  assert.match(redacted, /\[oculto\]/);
  assert.equal(cleanErrorMessage('  '), 'Error desconocido del agente.');
  assert.ok(cleanErrorMessage('x'.repeat(1000)).length <= 600);

  const ansi = cleanErrorMessage('\u001b[31mrojo\u001b[0m');
  assert.equal(ansi, 'rojo');
});
