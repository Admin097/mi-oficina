import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';

import { createHarness, rawHttp, waitFor, maxConcurrency, readJsonLines, sleep } from './helpers.js';
import { ROLE_INSTRUCTIONS } from '../shared/office-config.js';

const startRuns = (h) => h.runs().filter((run) => run.event === 'start');
const workspaceDir = (h) => path.join(h.tmp, 'workspace');
const worktreeDir = (h, agentId) => path.join(h.tmp, 'data', 'worktrees', agentId);
const activeLocks = (h) => fs.readdirSync(h.fakeDir).filter((name) => name.startsWith('active-'));

function gitOut(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } }).trim();
}

function createSseClient(port) {
  const events = [];
  let buffer = '';
  let status = null;
  let headers = null;
  let response = null;
  const req = http.request(
    { host: '127.0.0.1', port, method: 'GET', path: '/api/events', agent: false },
    (res) => {
      response = res;
      status = res.statusCode;
      headers = res.headers;
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buffer += chunk.replace(/\r\n/g, '\n');
        let index;
        while ((index = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, index);
          buffer = buffer.slice(index + 2);
          let eventName = 'message';
          let id = null;
          const dataLines = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('id:')) id = line.slice(3).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
          }
          if (!dataLines.length) continue;
          events.push({ event: eventName, id, state: JSON.parse(dataLines.join('\n')) });
        }
      });
    },
  );
  req.on('error', () => {});
  req.end();
  return {
    events,
    get status() {
      return status;
    },
    get headers() {
      return headers;
    },
    waitFor(predicate, options = {}) {
      return waitFor(() => events.find((item) => item.event === 'state' && predicate(item.state, item)), {
        timeout: options.timeout || 10_000,
        interval: 25,
        label: options.label || 'evento SSE',
      });
    },
    close() {
      try {
        req.destroy();
      } catch {
        // Ya estaba cerrada.
      }
      try {
        response?.destroy();
      } catch {
        // Ya estaba cerrada.
      }
    },
  };
}

test('sirve la interfaz con cabeceras de seguridad y solo acepta Host local', async (t) => {
  const h = await createHarness();
  t.after(() => h.close());

  const home = await rawHttp({ port: h.port, path: '/' });
  assert.equal(home.status, 200);
  assert.match(home.headers['content-type'], /text\/html/);
  assert.equal(home.headers['cache-control'], 'no-store');
  assert.match(home.headers['content-security-policy'], /default-src 'self'/);
  assert.match(home.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(home.headers['x-frame-options'], 'DENY');
  assert.equal(home.headers['x-content-type-options'], 'nosniff');
  assert.equal(home.headers['access-control-allow-origin'], undefined);
  assert.match(home.text, /assets\/app\.js/);

  const asset = await rawHttp({ port: h.port, path: '/assets/app.js' });
  assert.equal(asset.status, 200);
  assert.match(asset.headers['content-type'], /javascript/);
  assert.match(asset.headers['cache-control'], /immutable/);

  const session = await rawHttp({ port: h.port, path: '/api/session' });
  assert.equal(session.status, 200);
  assert.match(session.json.token, /^[A-Za-z0-9_-]{30,}$/);
  assert.equal(session.headers['cache-control'], 'no-store');

  const health = await rawHttp({ port: h.port, path: '/api/health' });
  assert.equal(health.status, 200);
  assert.deepEqual(health.json, { ok: true, name: 'mi-oficina' });

  const localhost = await rawHttp({ port: h.port, path: '/api/health', headers: { Host: `localhost:${h.port}` } });
  assert.equal(localhost.status, 200);

  const evilHost = await rawHttp({
    port: h.port,
    path: '/api/state',
    headers: { Host: `evil.example:${h.port}` },
  });
  assert.equal(evilHost.status, 403);
  assert.equal(evilHost.json.code, 'FORBIDDEN_HOST');

  const noPortHost = await rawHttp({ port: h.port, path: '/api/state', headers: { Host: '127.0.0.1' } });
  assert.equal(noPortHost.status, 403);
  assert.equal(noPortHost.json.code, 'FORBIDDEN_HOST');

  const sameNameOtherPort = await rawHttp({
    port: h.port,
    path: '/api/state',
    headers: { Host: '127.0.0.1:1' },
  });
  assert.equal(sameNameOtherPort.status, 403);

  const traversal = await rawHttp({ port: h.port, path: '/..%2f..%2fetc%2fpasswd' });
  assert.equal(traversal.status, 404);
  assert.doesNotMatch(traversal.text, /root:/);

  const missing = await rawHttp({ port: h.port, path: '/assets/no-existe.js' });
  assert.equal(missing.status, 404);
});

test('bloquea órdenes y mutaciones venidas de otras páginas web', async (t) => {
  const h = await createHarness();
  t.after(() => h.close());

  const body = { target: 'programador', text: 'Orden prohibida desde otro sitio' };

  const noToken = await h.api('POST', '/api/orders', body, { token: null });
  assert.equal(noToken.status, 403);
  assert.equal(noToken.json.code, 'BAD_TOKEN');

  const wrongToken = await h.api('POST', '/api/orders', body, { token: 'token-falso' });
  assert.equal(wrongToken.status, 403);
  assert.equal(wrongToken.json.code, 'BAD_TOKEN');

  const evilOrigin = await h.api('POST', '/api/orders', body, { origin: 'http://evil.example' });
  assert.equal(evilOrigin.status, 403);
  assert.equal(evilOrigin.json.code, 'BAD_ORIGIN');

  const nullOrigin = await h.api('POST', '/api/orders', body, { origin: 'null' });
  assert.equal(nullOrigin.status, 403);
  assert.equal(nullOrigin.json.code, 'BAD_ORIGIN');

  const missingOrigin = await h.api('POST', '/api/orders', body, { origin: null });
  assert.equal(missingOrigin.status, 403);
  assert.equal(missingOrigin.json.code, 'BAD_ORIGIN');

  const crossSite = await h.api('POST', '/api/orders', body, { secFetchSite: 'cross-site' });
  assert.equal(crossSite.status, 403);
  assert.equal(crossSite.json.code, 'BAD_ORIGIN');

  const preflight = await rawHttp({
    port: h.port,
    method: 'OPTIONS',
    path: '/api/orders',
    headers: {
      Origin: 'http://evil.example',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-oficina-token',
    },
  });
  assert.equal(preflight.status, 403);
  assert.equal(preflight.headers['access-control-allow-origin'], undefined);
  assert.equal(preflight.headers['access-control-allow-methods'], undefined);

  const plainText = await h.api('POST', '/api/orders', JSON.stringify(body), { contentType: 'text/plain' });
  assert.equal(plainText.status, 415);
  assert.equal(plainText.json.code, 'UNSUPPORTED_MEDIA_TYPE');

  const formLike = await rawHttp({
    port: h.port,
    method: 'POST',
    path: '/api/orders',
    headers: { Origin: 'http://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'target=programador&text=mal',
  });
  assert.equal(formLike.status, 403);

  const sameSiteFetch = await h.api('POST', '/api/orders', body, { secFetchSite: 'same-site' });
  assert.equal(sameSiteFetch.status, 403);

  const modelCsrf = await h.api(
    'PATCH',
    '/api/agents/revisor/model',
    { model: 'proveedor/modelo-uno' },
    { origin: 'http://evil.example' },
  );
  assert.equal(modelCsrf.status, 403);
  assert.equal(modelCsrf.json.code, 'BAD_ORIGIN');

  const stopCsrf = await h.api('POST', '/api/agents/revisor/stop', {}, { token: null });
  assert.equal(stopCsrf.status, 403);

  const unchanged = await h.getState();
  assert.equal(unchanged.messages.length, 0);
  assert.equal(unchanged.agents.programador.status, 'libre');
  assert.equal(unchanged.agents.programador.model, null);
  assert.deepEqual(unchanged.queue.active, []);
  assert.equal(unchanged.queue.pending.length, 0);
  assert.equal(startRuns(h).length, 0);
  assert.equal(fs.existsSync(path.join(h.tmp, 'data', 'worktrees')), false);

  // La misma petición con Origin, token y JSON correctos sí funciona.
  const valid = await h.api('POST', '/api/orders', { target: 'programador', text: 'Orden legítima' });
  assert.equal(valid.status, 200);
  assert.equal(valid.json.messages[0].text, 'Orden legítima');
  await waitFor(async () => (await h.getState()).agents.programador.status === 'terminado', {
    label: 'orden legítima termina',
  });
  const runs = startRuns(h);
  assert.equal(runs.length, 1);
  assert.equal(runs.some((run) => run.prompt.includes('Orden prohibida')), false);
});

test('orden directa: modelo por empleado, sesión continua, estados y respuesta', async (t) => {
  const h = await createHarness();
  t.after(() => h.close());

  const initial = await h.getState();
  for (const id of ['programador', 'revisor', 'tester']) {
    assert.equal(initial.agents[id].status, 'libre');
    assert.equal(initial.agents[id].model, null);
    assert.equal(initial.agents[id].alert, null);
    assert.equal(initial.pause, null);
  }

  const models = await rawHttp({ port: h.port, path: '/api/models' });
  assert.equal(models.status, 200);
  assert.deepEqual(models.json.models, ['proveedor/modelo-uno', 'proveedor/modelo-dos']);
  assert.equal(models.json.error, null);

  const chosen = await h.api('PATCH', '/api/agents/programador/model', { model: 'proveedor/modelo-dos' });
  assert.equal(chosen.status, 200);
  assert.equal(chosen.json.agents.programador.model, 'proveedor/modelo-dos');
  assert.equal(chosen.json.agents.revisor.model, null);

  const unknownModel = await h.api('PATCH', '/api/agents/programador/model', { model: 'no/existe' });
  assert.equal(unknownModel.status, 400);
  assert.equal(unknownModel.json.code, 'UNKNOWN_MODEL');

  const unknownAgent = await h.api('PATCH', '/api/agents/inexistente/model', { model: null });
  assert.equal(unknownAgent.status, 404);
  assert.equal(unknownAgent.json.code, 'UNKNOWN_AGENT');

  const badModel = await h.api('PATCH', '/api/agents/programador/model', { model: 123 });
  assert.equal(badModel.status, 400);
  assert.equal(badModel.json.code, 'BAD_MODEL');

  const empty = await h.api('POST', '/api/orders', { target: 'programador', text: '   ' });
  assert.equal(empty.status, 400);
  assert.equal(empty.json.code, 'EMPTY_ORDER');

  const badTarget = await h.api('POST', '/api/orders', { target: 'otro', text: 'hola' });
  assert.equal(badTarget.status, 400);
  assert.equal(badTarget.json.code, 'BAD_TARGET');

  const tooLong = await h.api('POST', '/api/orders', { target: 'programador', text: 'x'.repeat(4001) });
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.json.code, 'ORDER_TOO_LONG');

  const first = await h.api('POST', '/api/orders', { target: 'programador', text: 'Haz una suma' });
  assert.equal(first.status, 200);
  assert.equal(first.json.agents.programador.status, 'trabajando');
  assert.equal(first.json.agents.programador.phase, 'running');
  assert.deepEqual(first.json.queue.active.map((task) => task.agentId), ['programador']);
  assert.deepEqual(
    first.json.messages.map((m) => [m.channel, m.author, m.text]),
    [['programador', 'boss', 'Haz una suma']],
  );

  const done1 = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.programador.status === 'terminado' ? state : null;
  }, { label: 'primera orden termina' });
  assert.equal(done1.agents.programador.phase, null);
  assert.equal(done1.agents.programador.detail, null);
  assert.deepEqual(done1.queue.active, []);
  const chat1 = done1.messages.filter((m) => m.channel === 'programador');
  assert.equal(chat1.length, 2);
  assert.equal(chat1[1].author, 'programador');
  assert.match(chat1[1].text, /Respuesta simulada/);
  assert.match(chat1[1].text, /Modelo: proveedor\/modelo-dos/);
  assert.match(chat1[1].text, /Sesión: nueva/);

  const runs1 = startRuns(h);
  assert.equal(runs1.length, 1);
  assert.equal(runs1[0].model, 'proveedor/modelo-dos');
  assert.equal(runs1[0].session, null);
  const progWorktree = worktreeDir(h, 'programador');
  assert.equal(runs1[0].cwd, progWorktree);
  assert.equal(runs1[0].format, 'json');
  assert.equal(runs1[0].auto, true);
  assert.match(runs1[0].prompt, /Eres el Programador del equipo/);
  assert.match(runs1[0].prompt, /Haz una suma/);
  assert.match(runs1[0].prompt, /Nunca escribas ni muestres claves/);
  assert.match(runs1[0].prompt, /git worktree/);
  assert.equal(runs1[0].prompt.includes(ROLE_INSTRUCTIONS.revisor), false);

  // El proyecto principal es un repo git y el empleado trabaja en su propia copia.
  assert.equal(gitOut(workspaceDir(h), ['rev-parse', '--is-inside-work-tree']), 'true');
  assert.equal(gitOut(progWorktree, ['rev-parse', '--abbrev-ref', 'HEAD']), 'oficina/programador');
  assert.equal(gitOut(workspaceDir(h), ['rev-parse', '--abbrev-ref', 'HEAD']), 'main');
  const worktreeList = gitOut(workspaceDir(h), ['worktree', 'list', '--porcelain']);
  assert.match(worktreeList, /oficina\/programador/);
  assert.equal(/oficina\/revisor/.test(worktreeList), false);

  const saved1 = JSON.parse(fs.readFileSync(path.join(h.tmp, 'data', 'state.json'), 'utf8'));
  const session1 = saved1.agents.programador.sessionId;
  assert.match(session1, /^ses_fake_/);
  assert.equal(saved1.agents.programador.model, 'proveedor/modelo-dos');

  const second = await h.api('POST', '/api/orders', { target: 'programador', text: 'Ahora otra cosa' });
  assert.equal(second.status, 200);
  await waitFor(async () => {
    const state = await h.getState();
    return (
      state.messages.filter((m) => m.channel === 'programador').length === 4 &&
      state.agents.programador.status === 'terminado'
    );
  }, { label: 'segunda orden termina' });
  const runs2 = startRuns(h);
  assert.equal(runs2.length, 2);
  assert.equal(runs2[1].session, session1);
  assert.equal(runs2[1].model, 'proveedor/modelo-dos');
  assert.equal(runs2[1].cwd, progWorktree);
  const state2 = await h.getState();
  assert.match(
    state2.messages.filter((m) => m.channel === 'programador').at(-1).text,
    new RegExp(`Sesión: ${session1}`),
  );

  const freed = await h.api('POST', '/api/agents/programador/free', {});
  assert.equal(freed.status, 200);
  assert.equal(freed.json.agents.programador.status, 'libre');
  const freedAgain = await h.api('POST', '/api/agents/programador/free', {});
  assert.equal(freedAgain.status, 200);

  const cleared = await h.api('PATCH', '/api/agents/programador/model', { model: null });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.json.agents.programador.model, null);
  const savedAfterModelChange = JSON.parse(fs.readFileSync(path.join(h.tmp, 'data', 'state.json'), 'utf8'));
  assert.equal(savedAfterModelChange.agents.programador.sessionId, null);

  await h.api('POST', '/api/orders', { target: 'programador', text: 'Con modelo automático' });
  await waitFor(async () => {
    const state = await h.getState();
    return (
      state.messages.filter((m) => m.channel === 'programador').length === 6 &&
      state.agents.programador.status === 'terminado'
    );
  }, { label: 'tercera orden termina' });
  const runs3 = startRuns(h);
  assert.equal(runs3.length, 3);
  assert.equal(runs3[2].session, null);
  assert.equal(runs3[2].model, null);
  const thirdReply = (await h.getState()).messages.filter((m) => m.channel === 'programador').at(-1);
  assert.match(thirdReply.text, /Modelo: automático/);
  assert.match(thirdReply.text, /Sesión: nueva/);
  assert.equal(maxConcurrency(h.runs()), 1);
  assert.equal(h.violations().length, 0);
});

test('SSE: estado en vivo sin recargar, sin duplicados y recupera lo ocurrido al reconectar', async (t) => {
  const h = await createHarness({ fakeEnv: { FAKE_DELAY_MS: '140' } });
  t.after(() => h.close());

  // No se puede abrir el flujo desde otra página.
  const evilOrigin = await rawHttp({ port: h.port, path: '/api/events', headers: { Origin: 'http://evil.example' } });
  assert.equal(evilOrigin.status, 403);
  assert.equal(evilOrigin.json.code, 'BAD_ORIGIN');
  const crossSite = await rawHttp({ port: h.port, path: '/api/events', headers: { 'Sec-Fetch-Site': 'cross-site' } });
  assert.equal(crossSite.status, 403);
  const evilHost = await rawHttp({ port: h.port, path: '/api/events', headers: { Host: `evil.example:${h.port}` } });
  assert.equal(evilHost.status, 403);

  const client = createSseClient(h.port);
  t.after(() => client.close());

  const first = await client.waitFor((state) => state.bootId, { label: 'instantánea inicial por SSE' });
  assert.equal(client.status, 200);
  assert.match(client.headers['content-type'], /text\/event-stream/);
  assert.equal(client.headers['cache-control'], 'no-store, no-transform');
  assert.equal(first.id, `${first.state.bootId}:${first.state.version}`);
  assert.deepEqual(first.state.messages, []);
  assert.equal(first.state.agents.programador.status, 'libre');

  // Al enviar una orden, el cambio llega por el flujo sin volver a pedir /api/state.
  const sent = await h.api('POST', '/api/orders', { target: 'programador', text: 'SSE en vivo' });
  assert.equal(sent.status, 200);

  const live = await client.waitFor(
    (state) =>
      state.agents.programador.status === 'terminado' &&
      state.queue.active.length === 0 &&
      state.messages.some((m) => m.channel === 'programador' && m.author === 'programador'),
    { label: 'respuesta del agente llega por SSE' },
  );
  const liveMessages = live.state.messages.filter((m) => m.channel === 'programador');
  assert.deepEqual(
    liveMessages.map((m) => m.author),
    ['boss', 'programador'],
  );
  assert.match(liveMessages[1].text, /SSE en vivo/);
  assert.equal(new Set(live.state.messages.map((m) => m.id)).size, live.state.messages.length);

  const stateEvents = client.events.filter((item) => item.event === 'state');
  assert.ok(stateEvents.length >= 2, 'debe haber recibido varias actualizaciones');
  for (let index = 1; index < stateEvents.length; index += 1) {
    assert.ok(
      stateEvents[index].state.version > stateEvents[index - 1].state.version,
      'las versiones por SSE deben avanzar siempre',
    );
  }
  assert.equal(live.state.version, (await h.getState()).version);

  // Se corta la conexión; mientras tanto pasa otra cosa. Al reconectar, una
  // sola instantánea recupera todo lo perdido sin duplicar mensajes.
  client.close();
  await waitFor(() => h.server.sseClientCount() === 0, { label: 'el servidor limpia el SSE cerrado' });

  await h.api('POST', '/api/orders', { target: 'revisor', text: 'Mientras no había conexión' });
  const missed = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.revisor.status === 'terminado' ? state : null;
  }, { label: 'orden de revisor termina sin SSE' });
  assert.equal(client.events.at(-1).state.version < missed.version, true);

  const second = createSseClient(h.port);
  t.after(() => second.close());
  const recovered = await second.waitFor((state) => state.version >= missed.version, {
    label: 'instantánea al reconectar',
  });
  assert.equal(recovered.state.version, missed.version);
  assert.equal(recovered.state.agents.revisor.status, 'terminado');
  const recoveredIds = recovered.state.messages.map((m) => m.id);
  assert.equal(new Set(recoveredIds).size, recoveredIds.length);
  assert.equal(recoveredIds.length, 4);
  assert.deepEqual(
    recovered.state.messages.map((m) => [m.channel, m.author]),
    [
      ['programador', 'boss'],
      ['programador', 'programador'],
      ['revisor', 'boss'],
      ['revisor', 'revisor'],
    ],
  );
  assert.equal(recovered.id, `${missed.bootId}:${missed.version}`);
});

test('equipo: Programador primero, Revisor y Tester esperan y trabajan en sus propias copias; fusión en serie', async (t) => {
  // Suficiente duración para que Revisor y Tester se solapen aunque preparar
  // cada copia con git tarde en este entorno.
  const h = await createHarness({ fakeEnv: { FAKE_DELAY_MS: '2000' } });
  t.after(() => h.close());

  // Antes del equipo, Revisor ya tiene su copia creada con un archivo suyo.
  const prep = await h.api('POST', '/api/orders', { target: 'revisor', text: 'Prepara mi copia [ESCRIBE:viejo.txt]' });
  assert.equal(prep.status, 200);
  const prepState = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.revisor.status === 'terminado' && state.queue.active.length === 0 ? state : null;
  }, { label: 'orden previa del revisor' });
  const nonTeamBefore = prepState.messages.filter((m) => m.channel !== 'team').length;
  const revisorSession = JSON.parse(
    fs.readFileSync(path.join(h.tmp, 'data', 'state.json'), 'utf8'),
  ).agents.revisor.sessionId;
  assert.match(revisorSession, /^ses_fake_/);
  assert.equal(fs.existsSync(path.join(workspaceDir(h), 'viejo.txt')), true);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'revisor'), 'viejo.txt')), true);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'revisor'), 'hecho-por-programador.txt')), false);

  const teamText = 'Haced el trabajo [ESCRIBE_POR_AGENTE] [LEE:hecho-por-programador.txt]';
  const teamOrder = await h.api('POST', '/api/orders', { target: 'team', text: teamText });
  assert.equal(teamOrder.status, 200);
  const snapshot = teamOrder.json;
  assert.deepEqual(
    snapshot.messages.filter((m) => m.channel === 'team').map((m) => [m.channel, m.author, m.text]),
    [['team', 'boss', teamText]],
  );
  for (const id of ['programador', 'revisor', 'tester']) assert.equal(snapshot.agents[id].status, 'trabajando');
  assert.equal(snapshot.agents.programador.phase, 'running');
  assert.equal(snapshot.agents.programador.waitingFor, null);
  assert.equal(snapshot.agents.revisor.phase, 'queued');
  assert.equal(snapshot.agents.revisor.waitingFor, 'programador');
  assert.equal(snapshot.agents.tester.phase, 'queued');
  assert.equal(snapshot.agents.tester.waitingFor, 'programador');
  assert.equal(snapshot.agents.revisor.queued, 1);
  assert.equal(snapshot.agents.tester.queued, 1);
  assert.deepEqual(snapshot.queue.active.map((task) => task.agentId), ['programador']);
  assert.deepEqual(snapshot.queue.pending.map((task) => task.agentId), ['revisor', 'tester']);
  assert.ok(snapshot.queue.pending.every((task) => task.channel === 'team' && task.team === true));
  assert.ok(snapshot.queue.pending.every((task) => task.waitingFor === 'programador'));

  const finished = await waitFor(async () => {
    const state = await h.getState();
    const done = ['programador', 'revisor', 'tester'].every((id) => state.agents[id].status === 'terminado');
    return done && state.queue.active.length === 0 && state.queue.pending.length === 0 ? state : null;
  }, { label: 'orden de equipo termina', timeout: 15_000 });

  const teamMessages = finished.messages.filter((m) => m.channel === 'team');
  assert.deepEqual(
    teamMessages.map((m) => m.author),
    ['boss', 'programador', 'revisor', 'tester'],
  );
  assert.ok(teamMessages.slice(1).every((m) => m.kind === undefined));
  assert.equal(
    finished.messages.filter((m) => m.channel !== 'team').length,
    nonTeamBefore,
    'la orden de equipo solo habla por el canal del equipo',
  );
  for (const id of ['programador', 'revisor', 'tester']) {
    assert.equal(finished.agents[id].phase, null);
    assert.equal(finished.agents[id].queued, 0);
    assert.equal(finished.agents[id].waitingFor, null);
  }
  // Revisor y Tester ven en su copia el archivo que integró Programador.
  for (const id of ['programador', 'revisor', 'tester']) {
    const reply = teamMessages.find((m) => m.author === id).text;
    assert.match(reply, /Leído → hecho-por-programador\.txt: Hecho por programador en programador/);
  }

  const runs = h.runs();
  const starts = startRuns(h);
  const teamStarts = starts.filter((run) => run.prompt.includes(teamText));
  assert.equal(teamStarts.length, 3);
  const byAgent = Object.fromEntries(teamStarts.map((run) => [run.agent, run]));
  assert.deepEqual(Object.keys(byAgent).sort(), ['programador', 'revisor', 'tester']);
  assert.equal(byAgent.programador.cwd, worktreeDir(h, 'programador'));
  assert.equal(byAgent.revisor.cwd, worktreeDir(h, 'revisor'));
  assert.equal(byAgent.tester.cwd, worktreeDir(h, 'tester'));
  // Los tres cwd son distintos: cada uno tiene su propia copia.
  assert.equal(new Set(teamStarts.map((run) => run.cwd)).size, 3);

  assert.match(byAgent.programador.prompt, /Eres el Programador del equipo/);
  assert.match(byAgent.revisor.prompt, /Eres el Revisor del equipo/);
  assert.match(byAgent.tester.prompt, /Eres el Tester del equipo/);
  for (const run of teamStarts) {
    assert.match(run.prompt, /a todo el equipo/);
    assert.match(run.prompt, /git worktree/);
    assert.equal(run.prompt.includes(teamText), true);
    // Cada empleado conserva su propia sesión; Revisor ya había trabajado antes.
    assert.equal(run.session, run.agent === 'revisor' ? revisorSession : null);
  }
  assert.match(byAgent.programador.prompt, /Si eres Programador, trabajas primero/);
  assert.match(byAgent.revisor.prompt, /esperas a que Programador termine/);
  assert.match(byAgent.tester.prompt, /esperas a que Programador termine/);

  // Revisor y Tester no empiezan hasta que Programador termina.
  const progEnd = runs.find((run) => run.event === 'end' && run.agent === 'programador');
  assert.ok(progEnd, 'Programador debió terminar');
  assert.ok(byAgent.revisor.at >= progEnd.at, 'Revisor espera a que Programador acabe');
  assert.ok(byAgent.tester.at >= progEnd.at, 'Tester espera a que Programador acabe');

  // Revisor y Tester trabajan a la vez, cada uno en su propia copia.
  assert.equal(maxConcurrency(runs, 'programador'), 1);
  assert.equal(maxConcurrency(runs, 'revisor'), 1);
  assert.equal(maxConcurrency(runs, 'tester'), 1);
  assert.ok(maxConcurrency(runs) >= 2, 'Revisor y Tester deben poder trabajar en paralelo');
  assert.equal(h.violations().length, 0);

  // La copia de Revisor se puso al día: conserva lo suyo e incorpora lo de Programador.
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'revisor'), 'viejo.txt')), true);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'revisor'), 'hecho-por-programador.txt')), true);

  // Todos los cambios quedaron integrados en la rama principal.
  for (const file of ['viejo.txt', 'hecho-por-programador.txt', 'hecho-por-revisor.txt', 'hecho-por-tester.txt']) {
    assert.equal(fs.existsSync(path.join(workspaceDir(h), file)), true, `falta ${file} en la rama principal`);
  }
  assert.equal(gitOut(workspaceDir(h), ['status', '--porcelain']), '');
  // 4 fusiones: la orden previa de Revisor y las tres del equipo.
  assert.equal(gitOut(workspaceDir(h), ['log', '--merges', '--format=%s']).split('\n').length, 4);
  assert.ok(startRuns(h).length === 4);

  // Órdenes directas: Revisor y Tester también esperan a Programador y leen
  // en su copia el archivo que él acaba de integrar.
  const directP = await h.api('POST', '/api/orders', { target: 'programador', text: 'Turno P [ESCRIBE:de-p.txt]' });
  assert.equal(directP.status, 200);
  const directR = await h.api('POST', '/api/orders', { target: 'revisor', text: 'Revisa tras P [LEE:de-p.txt]' });
  assert.equal(directR.status, 200);
  const directT = await h.api('POST', '/api/orders', { target: 'tester', text: 'Prueba tras P [LEE:de-p.txt]' });
  assert.equal(directT.status, 200);
  assert.equal(directR.json.agents.revisor.phase, 'queued');
  assert.equal(directR.json.agents.revisor.waitingFor, 'programador');
  assert.equal(directT.json.agents.tester.phase, 'queued');
  assert.equal(directT.json.agents.tester.waitingFor, 'programador');
  assert.deepEqual(
    directT.json.queue.pending.map((task) => [task.agentId, task.waitingFor]),
    [
      ['revisor', 'programador'],
      ['tester', 'programador'],
    ],
  );

  const busyFree = await h.api('POST', '/api/agents/tester/free', {});
  assert.equal(busyFree.status, 409);
  assert.equal(busyFree.json.code, 'AGENT_BUSY');

  const directDone = await waitFor(async () => {
    const state = await h.getState();
    const replied = ['programador', 'revisor', 'tester'].every((id) => {
      const channel = state.messages.filter((m) => m.channel === id);
      const orderIndex = channel.findLastIndex((m) => m.author === 'boss' && /Turno P|Revisa tras P|Prueba tras P/.test(m.text));
      return orderIndex >= 0 && channel.slice(orderIndex + 1).some((m) => m.author === id);
    });
    const idle = ['programador', 'revisor', 'tester'].every((id) => state.agents[id].status === 'terminado');
    return replied && idle && state.queue.active.length === 0 && state.queue.pending.length === 0 ? state : null;
  }, { label: 'órdenes directas terminan', timeout: 20_000 });

  assert.match(
    directDone.messages.filter((m) => m.channel === 'revisor').at(-1).text,
    /Leído → de-p\.txt: Escrito por programador\./,
  );
  assert.match(
    directDone.messages.filter((m) => m.channel === 'tester').at(-1).text,
    /Leído → de-p\.txt: Escrito por programador\./,
  );

  const directStarts = startRuns(h).filter((run) => /Turno P|Revisa tras P|Prueba tras P/.test(run.prompt));
  assert.equal(directStarts.length, 3);
  const dp = directStarts.find((run) => run.agent === 'programador');
  const dr = directStarts.find((run) => run.agent === 'revisor');
  const dt = directStarts.find((run) => run.agent === 'tester');
  const dpEnd = h.runs().find((run) => run.event === 'end' && run.pid === dp.pid);
  assert.ok(dr.at >= dpEnd.at && dt.at >= dpEnd.at, 'Revisor y Tester esperan a Programador también en órdenes directas');
  assert.equal(new Set([dp.cwd, dr.cwd, dt.cwd]).size, 3);
  assert.equal(maxConcurrency(h.runs(), 'programador'), 1);
  assert.equal(maxConcurrency(h.runs(), 'revisor'), 1);
  assert.equal(maxConcurrency(h.runs(), 'tester'), 1);
  assert.equal(h.violations().length, 0);
  await waitFor(() => activeLocks(h).length === 0, { label: 'sin procesos activos' });

  const nothing = await h.api('POST', '/api/agents/programador/stop', {});
  assert.equal(nothing.status, 409);
  assert.equal(nothing.json.code, 'NOTHING_TO_STOP');
});

test('integración en serie: un conflicto se avisa, no rompe la rama principal y respalda la rama del agente', async (t) => {
  const h = await createHarness({ fakeEnv: { FAKE_DELAY_MS: '2000' } });
  t.after(() => h.close());

  const order = await h.api('POST', '/api/orders', {
    target: 'team',
    text: 'Editad el mismo archivo [ESCRIBE:compartido.txt] CONFLICTO',
  });
  assert.equal(order.status, 200);

  const settled = await waitFor(async () => {
    const state = await h.getState();
    const idle = ['programador', 'revisor', 'tester'].every((id) => state.agents[id].status !== 'trabajando');
    return idle && state.queue.active.length === 0 && state.queue.pending.length === 0 ? state : null;
  }, { label: 'el equipo termina con un conflicto', timeout: 15_000 });

  assert.equal(settled.agents.programador.status, 'terminado');
  const failedId = ['revisor', 'tester'].find((id) => settled.agents[id].status === 'error');
  const winnerId = ['revisor', 'tester'].find((id) => settled.agents[id].status === 'terminado');
  assert.ok(failedId && winnerId, 'uno de los dos debe integrar y el otro avisar del conflicto');
  const failedMeta = failedId === 'revisor' ? 'Revisor' : 'Tester';
  assert.match(settled.agents[failedId].detail, /No se pudieron juntar los cambios/);
  assert.match(settled.agents[failedId].detail, /conflictos/i);
  assert.match(settled.agents[failedId].detail, /respaldo-/);

  const teamMessages = settled.messages.filter((m) => m.channel === 'team');
  assert.deepEqual(
    teamMessages.slice(0, 2).map((m) => [m.author, m.kind || null]),
    [
      ['boss', null],
      ['programador', null],
    ],
  );
  const tail = teamMessages.slice(2);
  assert.equal(tail.length, 2);
  assert.ok(tail.some((m) => m.author === winnerId && m.kind === undefined));
  const errorMessage = tail.find((m) => m.author === 'system');
  assert.ok(errorMessage, 'debe avisar del conflicto en el chat');
  assert.equal(errorMessage.kind, 'error');
  assert.match(errorMessage.text, new RegExp(`^${failedMeta}: No se pudieron juntar los cambios`));
  assert.equal(settled.pause, null, 'un conflicto de fusión no es la alerta de 3 errores de compilación');

  // La rama principal queda limpia con la versión del que integró primero.
  const ws = workspaceDir(h);
  assert.equal(gitOut(ws, ['status', '--porcelain']), '');
  assert.match(fs.readFileSync(path.join(ws, 'compartido.txt'), 'utf8'), new RegExp(`^versión de ${winnerId} \\(pid \\d+\\)\\n$`));
  assert.throws(() => gitOut(ws, ['rev-parse', '--verify', '-q', 'MERGE_HEAD']));
  assert.equal(gitOut(ws, ['log', '--merges', '--format=%s']).split('\n').length, 2);
  const branches = gitOut(ws, ['branch', '--format=%(refname:short)']);
  assert.match(branches, new RegExp(`oficina/respaldo-${failedId}-`));

  // El agente que chocó puede seguir trabajando: su siguiente copia parte de
  // la rama principal ya integrada y ve la versión ganadora.
  const retry = await h.api('POST', '/api/orders', {
    target: failedId,
    text: 'Recupera [LEE:compartido.txt]',
  });
  assert.equal(retry.status, 200);
  const recovered = await waitFor(async () => {
    const state = await h.getState();
    return state.agents[failedId].status === 'terminado' && state.queue.active.length === 0 ? state : null;
  }, { label: 'el agente se recupera tras el conflicto' });
  const reply = recovered.messages.filter((m) => m.channel === failedId).at(-1);
  assert.match(reply.text, new RegExp(`Leído → compartido\\.txt: versión de ${winnerId} \\(pid \\d+\\)`));
  assert.equal(gitOut(ws, ['status', '--porcelain']), '');
  assert.equal(h.violations().length, 0);
});

test('regla de 3 errores: se detiene la tarea, Tester avisa con señal y chat, y nada se reintenta hasta que el jefe responde', async (t) => {
  let h = await createHarness({ fakeEnv: { FAKE_COMPILE_GAP_MS: '80' } });
  t.after(async () => {
    await h?.close();
    fs.rmSync(h.tmp, { recursive: true, force: true });
  });

  const alertOrder = await h.api('POST', '/api/orders', {
    target: 'team',
    text: 'Arregla la compilación COMPILA_FALLA [ESCRIBE:roto2.txt]',
  });
  assert.equal(alertOrder.status, 200);

  const paused = await waitFor(async () => {
    const state = await h.getState();
    return state.pause?.active && state.queue.active.length === 0 && state.agents.tester.alert ? state : null;
  }, { label: 'alerta por 3 errores de compilación', timeout: 15_000 });

  // La tarea se detuvo y la oficina queda en pausa.
  assert.equal(paused.pause.kind, 'compile-repeat');
  assert.equal(paused.pause.agentId, 'programador');
  assert.equal(paused.pause.agentName, 'Programador');
  assert.equal(paused.pause.channel, 'team');
  assert.equal(paused.pause.count, 3);
  assert.match(paused.pause.error, /^Type 'string' is not assignable to type 'number'\.$/);
  assert.equal(paused.pause.attempts.length, 3);
  assert.deepEqual(
    paused.pause.attempts.map((item) => item.attempt),
    [1, 2, 3],
  );
  for (const item of paused.pause.attempts) {
    assert.match(item.excerpt, /error TS2322: Type 'string' is not assignable to type 'number'\./);
    assert.match(item.excerpt, /^src\/App\.tsx\(\d+,\d+\)/);
  }

  assert.equal(paused.agents.programador.status, 'error');
  assert.match(paused.agents.programador.detail, /mismo error de compilación ocurrió 3 veces/);
  assert.match(paused.agents.programador.detail, /Type 'string' is not assignable to type 'number'/);
  assert.equal(paused.agents.programador.alert, null);

  // Tester queda con la señal visible (alert) y en estado de alerta.
  assert.equal(paused.agents.tester.status, 'error');
  assert.match(paused.agents.tester.detail, /^Alerta: mismo error de compilación 3 veces/);
  assert.ok(paused.agents.tester.alert);
  assert.equal(paused.agents.tester.alert.kind, 'compile-repeat');
  assert.equal(paused.agents.tester.alert.agentId, 'programador');
  assert.equal(paused.agents.tester.alert.count, 3);
  assert.equal(paused.agents.tester.alert.error, paused.pause.error);
  assert.equal(paused.agents.revisor.alert, null);
  assert.equal(paused.agents.revisor.status, 'libre');

  // No quedan tareas pendientes de la orden fallida.
  assert.deepEqual(paused.queue.active, []);
  assert.deepEqual(paused.queue.pending, []);
  assert.equal(paused.agents.programador.phase, null);
  assert.equal(paused.agents.tester.phase, null);

  // Tester avisa en el chat: error + lo ya intentado + espera de orden.
  const teamMessages = paused.messages.filter((m) => m.channel === 'team');
  assert.deepEqual(
    teamMessages.map((m) => [m.author, m.kind]),
    [
      ['boss', undefined],
      ['tester', 'alert'],
    ],
  );
  const alertMessage = teamMessages[1];
  assert.match(paused.pause.taskId, /^task_/);
  assert.equal(alertMessage.taskId, paused.pause.taskId);
  assert.match(alertMessage.text, /^Tester avisa: se detuvo la tarea de Programador/);
  assert.match(alertMessage.text, /mismo error de compilación ocurrió 3 veces/);
  assert.match(alertMessage.text, /Error: Type 'string' is not assignable to type 'number'\./);
  assert.match(alertMessage.text, /Lo ya intentado:\n1\. src\/App\.tsx\(\d+,\d+\): error TS2322/);
  assert.match(alertMessage.text, /\n2\. src\/App\.tsx/);
  assert.match(alertMessage.text, /\n3\. src\/App\.tsx/);
  assert.match(alertMessage.text, /no se reintentará nada hasta que el jefe responda con una nueva orden/);

  // El proceso hijo fue detenido (no sigue vivo esperando 60 s) y no se
  // lanzaron Revisor ni Tester.
  const runsAfterAlert = h.runs();
  const startsAfterAlert = startRuns(h);
  assert.equal(startsAfterAlert.length, 1);
  assert.equal(startsAfterAlert[0].agent, 'programador');
  assert.equal(startsAfterAlert[0].cwd, worktreeDir(h, 'programador'));
  assert.ok(runsAfterAlert.some((run) => run.event === 'compile-error' && run.attempt === 3));
  const progEnd = runsAfterAlert.find((run) => run.event === 'end' && run.agent === 'programador');
  assert.ok(progEnd, 'el proceso de Programador debió terminar');
  assert.equal(progEnd.code, 143);
  assert.deepEqual(activeLocks(h), []);

  // Los cambios a medias se descartaron de la copia y no llegaron a main.
  const ws = workspaceDir(h);
  assert.equal(fs.existsSync(path.join(ws, 'roto.txt')), false);
  assert.equal(fs.existsSync(path.join(ws, 'roto2.txt')), false);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'programador'), 'roto.txt')), false);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'programador'), 'roto2.txt')), false);
  assert.equal(gitOut(worktreeDir(h, 'programador'), ['status', '--porcelain']), '');
  assert.equal(gitOut(ws, ['status', '--porcelain']), '');
  assert.equal(gitOut(ws, ['log', '--oneline']).split('\n').length, 1);

  // Esperar no reintenta nada ni cambia el estado.
  await sleep(450);
  const stillPaused = await h.getState();
  assert.equal(stillPaused.pause.active, true);
  assert.equal(startsAfterAlert.length, 1);
  assert.equal(startRuns(h).length, 1);
  assert.equal(stillPaused.messages.filter((m) => m.channel === 'team').length, 2);

  // La pausa y los intentos quedan guardados en disco.
  const statePath = path.join(h.tmp, 'data', 'state.json');
  const saved = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  assert.equal(saved.pause.active, true);
  assert.equal(saved.pause.attempts.length, 3);
  assert.equal(saved.pause.error, paused.pause.error);
  assert.equal(saved.agents.programador.status, 'error');
  assert.equal(saved.agents.tester.status, 'error');

  // Si se reinicia el servidor, la oficina sigue en espera y Tester sigue avisando.
  const { tmp: sharedTmp, fakeEnv: sharedFakeEnv, env: sharedEnv } = h;
  await h.close({ keep: true });
  h = await createHarness({ tmp: sharedTmp, fakeEnv: sharedFakeEnv, env: sharedEnv });
  const restarted = await h.getState();
  assert.equal(restarted.pause.active, true);
  assert.equal(restarted.pause.attempts.length, 3);
  assert.ok(restarted.agents.tester.alert);
  assert.equal(restarted.agents.programador.status, 'error');
  assert.equal(startRuns(h).length, 1, 'reiniciar no debe reintentar la tarea fallida');

  // Cualquier orden nueva del jefe es su respuesta: levanta la pausa y limpia
  // la alerta de Tester; la orden fallida no se vuelve a lanzar sola.
  const response = await h.api('POST', '/api/orders', {
    target: 'programador',
    text: 'Prueba otra vez con cuidado [ESCRIBE:arreglado.txt]',
  });
  assert.equal(response.status, 200);
  assert.equal(response.json.pause, null);
  assert.equal(response.json.agents.tester.alert, null);
  assert.equal(response.json.agents.tester.status, 'libre');
  assert.equal(response.json.agents.programador.status, 'trabajando');

  const fixed = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.programador.status === 'terminado' && state.queue.active.length === 0 ? state : null;
  }, { label: 'la orden de respuesta termina' });
  assert.equal(fixed.pause, null);
  assert.equal(fixed.agents.programador.detail, null);
  assert.equal(fixed.messages.filter((m) => m.channel === 'team').length, 2, 'la orden vieja no se reintenta');
  assert.equal(fixed.messages.filter((m) => m.channel === 'programador').at(-1).author, 'programador');
  assert.equal(fs.existsSync(path.join(ws, 'arreglado.txt')), true);
  assert.equal(fs.existsSync(path.join(ws, 'roto.txt')), false);
  const startsAfterFix = startRuns(h);
  assert.equal(startsAfterFix.length, 2);
  assert.equal(startsAfterFix[1].agent, 'programador');
  assert.match(startsAfterFix[1].prompt, /Prueba otra vez con cuidado/);
  assert.equal(startsAfterFix[1].prompt.includes('COMPILA_FALLA'), false);
  assert.equal(startRuns(h).filter((run) => run.agent !== 'programador').length, 0);
  assert.equal(h.violations().length, 0);

  // También funciona si quien se queda en bucle es el propio Tester.
  const testerFail = await h.api('POST', '/api/orders', {
    target: 'tester',
    text: 'Prueba rota COMPILA_FALLA',
  });
  assert.equal(testerFail.status, 200);
  const testerPaused = await waitFor(async () => {
    const state = await h.getState();
    return state.pause?.active && state.pause.agentId === 'tester' && state.queue.active.length === 0 ? state : null;
  }, { label: 'alerta cuando falla Tester', timeout: 15_000 });
  assert.equal(testerPaused.agents.tester.status, 'error');
  assert.equal(testerPaused.agents.tester.alert.agentId, 'tester');
  const testerAlertMessage = testerPaused.messages.filter((m) => m.channel === 'tester').at(-1);
  assert.equal(testerAlertMessage.author, 'tester');
  assert.equal(testerAlertMessage.kind, 'alert');
  assert.match(testerAlertMessage.text, /se detuvo la tarea de Tester/);

  const testerResponse = await h.api('POST', '/api/orders', {
    target: 'tester',
    text: 'Prueba la versión corregida [ESCRIBE:tester-ok.txt]',
  });
  assert.equal(testerResponse.status, 200);
  assert.equal(testerResponse.json.pause, null);
  assert.equal(testerResponse.json.agents.tester.alert, null);
  const testerDone = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.tester.status === 'terminado' && state.queue.active.length === 0 ? state : null;
  }, { label: 'Tester se recupera tras responder' });
  assert.equal(testerDone.pause, null);
  assert.equal(fs.existsSync(path.join(ws, 'tester-ok.txt')), true);
  assert.equal(startRuns(h).length, 4);
  assert.equal(h.violations().length, 0);
});

test('errores del agente: estado error, mensaje visible, secretos redactados y copia limpia', async (t) => {
  const h = await createHarness();
  t.after(() => h.close());

  const failed = await h.api('POST', '/api/orders', { target: 'revisor', text: 'FALLA_CLAVE revisa esto' });
  assert.equal(failed.status, 200);

  const errorState = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.revisor.status === 'error' ? state : null;
  }, { label: 'estado error del revisor' });

  assert.match(errorState.agents.revisor.detail, /\[oculto\]/);
  assert.match(errorState.agents.revisor.detail, /Error del proveedor/);
  const serialized = JSON.stringify(errorState);
  assert.equal(serialized.includes('sk-supersecreto'), false);
  const errorMessage = errorState.messages.filter((m) => m.channel === 'revisor').at(-1);
  assert.equal(errorMessage.author, 'system');
  assert.equal(errorMessage.kind, 'error');
  assert.match(errorMessage.text, /^Revisor: /);
  assert.match(errorMessage.text, /\[oculto\]/);
  assert.equal(errorMessage.text.includes('sk-supersecreto'), false);

  const saved = fs.readFileSync(path.join(h.tmp, 'data', 'state.json'), 'utf8');
  assert.equal(saved.includes('sk-supersecreto'), false);

  const retry = await h.api('POST', '/api/orders', { target: 'revisor', text: 'Revisa el proyecto con calma' });
  assert.equal(retry.status, 200);
  assert.equal(retry.json.agents.revisor.status, 'trabajando');

  const recovered = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.revisor.status === 'terminado' ? state : null;
  }, { label: 'el revisor se recupera' });
  assert.equal(recovered.agents.revisor.detail, null);
  const last = recovered.messages.filter((m) => m.channel === 'revisor').at(-1);
  assert.equal(last.author, 'revisor');
  assert.match(last.text, /Respuesta simulada/);

  // Un fallo con archivo a medias: se descarta y no llega a la rama principal.
  const parseFailure = await h.api('POST', '/api/orders', { target: 'tester', text: 'FALLA_AQUI falla' });
  assert.equal(parseFailure.status, 200);
  const failState = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.tester.status === 'error' ? state : null;
  }, { label: 'error del tester' });
  assert.match(failState.agents.tester.detail, /Fallo simulado del agente/);
  assert.equal(fs.existsSync(path.join(h.tmp, 'workspace', 'fallo.txt')), false);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'tester'), 'fallo.txt')), false);
  assert.equal(gitOut(worktreeDir(h, 'tester'), ['status', '--porcelain']), '');

  const stderrFailure = await h.api('POST', '/api/orders', { target: 'tester', text: 'SIN_JSON falla' });
  assert.equal(stderrFailure.status, 200);
  const stderrState = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.tester.status === 'error' && /JSON/.test(state.agents.tester.detail || '') ? state : null;
  }, { label: 'error sin JSON del tester' });
  assert.match(stderrState.agents.tester.detail, /fallo sin evento JSON/);
  assert.equal(stderrState.pause, null);
});

test('detener a un empleado cancela su tarea activa y sus pendientes sin frenar al resto', async (t) => {
  const h = await createHarness();
  t.after(() => h.close());

  await h.api('POST', '/api/orders', { target: 'programador', text: 'Trabajo largo [LENTO] [ESCRIBE:lento.txt]' });
  await waitFor(async () => {
    const state = await h.getState();
    return (
      state.queue.active.some((task) => task.agentId === 'programador') &&
      state.agents.programador.phase === 'running' &&
      startRuns(h).some((run) => run.prompt.includes('Trabajo largo [LENTO]'))
    );
  }, { label: 'tarea lenta activa' });
  await waitFor(() => fs.existsSync(path.join(worktreeDir(h, 'programador'), 'lento.txt')), {
    label: 'el agente escribió el archivo antes de ser detenido',
  });

  const secondP = await h.api('POST', '/api/orders', { target: 'programador', text: 'Segundo trabajo P' });
  assert.equal(secondP.status, 200);
  assert.equal(secondP.json.agents.programador.queued, 1);

  const team = await h.api('POST', '/api/orders', { target: 'team', text: 'Orden para equipo' });
  assert.equal(team.status, 200);
  assert.equal(team.json.agents.programador.queued, 2);
  assert.deepEqual(
    team.json.queue.pending.map((task) => task.agentId),
    ['programador', 'programador', 'revisor', 'tester'],
  );

  const stopped = await h.api('POST', '/api/agents/programador/stop', {});
  assert.equal(stopped.status, 200);
  assert.deepEqual(stopped.json.stopped, { stoppedActive: true, canceledPending: 2 });
  assert.deepEqual(
    stopped.json.queue.pending.map((task) => task.agentId),
    ['revisor', 'tester'],
  );
  assert.ok(stopped.json.messages.some((m) => m.channel === 'team' && m.kind === 'cancel' && /Programador/.test(m.text)));
  assert.ok(
    stopped.json.messages.some((m) => m.channel === 'programador' && m.kind === 'cancel' && /cancelada/.test(m.text)),
  );

  const final = await waitFor(async () => {
    const state = await h.getState();
    const done =
      state.agents.programador.status === 'libre' &&
      state.agents.revisor.status === 'terminado' &&
      state.agents.tester.status === 'terminado' &&
      state.queue.active.length === 0 &&
      state.queue.pending.length === 0;
    return done ? state : null;
  }, { label: 'el equipo termina tras cancelar al programador', timeout: 15_000 });

  assert.equal(final.agents.programador.status, 'libre');
  assert.equal(final.agents.programador.detail, null);
  assert.equal(final.pause, null);
  assert.equal(final.agents.tester.alert, null);
  const pMessages = final.messages.filter((m) => m.channel === 'programador');
  assert.equal(pMessages.filter((m) => m.kind === 'cancel').length, 2);
  assert.ok(pMessages.some((m) => m.kind === 'cancel' && /detenida/.test(m.text)));
  assert.ok(pMessages.some((m) => m.kind === 'cancel' && /cancelada/.test(m.text)));

  const teamMessages = final.messages.filter((m) => m.channel === 'team');
  assert.deepEqual(
    teamMessages.map((m) => m.author),
    ['boss', 'system', 'revisor', 'tester'],
  );
  assert.equal(teamMessages[1].kind, 'cancel');
  assert.match(teamMessages[1].text, /Programador/);

  const runs = startRuns(h);
  assert.equal(runs.filter((run) => run.prompt.includes('Segundo trabajo P')).length, 0);
  assert.equal(runs.filter((run) => run.prompt.includes('Orden para equipo')).length, 2);
  assert.equal(
    runs.filter((run) => run.prompt.includes('Orden para equipo') && /Eres el Programador/.test(run.prompt)).length,
    0,
  );
  assert.equal(runs.filter((run) => run.prompt.includes('Trabajo largo [LENTO]')).length, 1);
  assert.equal(h.violations().length, 0);
  await waitFor(() => activeLocks(h).length === 0, { label: 'candados liberados' });

  // Los cambios a medias de la tarea detenida se descartan.
  assert.equal(fs.existsSync(path.join(workspaceDir(h), 'lento.txt')), false);
  assert.equal(fs.existsSync(path.join(worktreeDir(h, 'programador'), 'lento.txt')), false);
  assert.equal(gitOut(worktreeDir(h, 'programador'), ['status', '--porcelain']), '');

  const again = await h.api('POST', '/api/agents/programador/stop', {});
  assert.equal(again.status, 409);
  assert.equal(again.json.code, 'NOTHING_TO_STOP');
});

test('persiste chat, modelo y sesión tras reiniciar, y marca tareas interrumpidas', async (t) => {
  let h = await createHarness();
  t.after(async () => {
    await h?.close();
    fs.rmSync(h.tmp, { recursive: true, force: true });
  });

  const selected = await h.api('PATCH', '/api/agents/tester/model', { model: 'proveedor/modelo-dos' });
  assert.equal(selected.status, 200);
  await h.api('POST', '/api/orders', { target: 'tester', text: 'Primera orden persistente' });
  const before = await waitFor(async () => {
    const state = await h.getState();
    return state.agents.tester.status === 'terminado' ? state : null;
  }, { label: 'primera orden del tester' });

  const saved1 = JSON.parse(fs.readFileSync(path.join(h.tmp, 'data', 'state.json'), 'utf8'));
  const testerSession = saved1.agents.tester.sessionId;
  assert.match(testerSession, /^ses_fake_/);
  const oldToken = h.token;
  const oldBoot = before.bootId;
  const oldMessages = before.messages;
  const { tmp: sharedTmp, fakeEnv: sharedFakeEnv, env: sharedEnv } = h;

  await h.close({ keep: true });
  h = await createHarness({ tmp: sharedTmp, fakeEnv: sharedFakeEnv, env: sharedEnv });
  assert.notEqual(h.token, oldToken);

  const restarted = await h.getState();
  assert.notEqual(restarted.bootId, oldBoot);
  assert.deepEqual(restarted.messages, oldMessages);
  assert.equal(restarted.agents.tester.status, 'terminado');
  assert.equal(restarted.agents.tester.model, 'proveedor/modelo-dos');
  assert.equal(restarted.agents.programador.status, 'libre');

  const staleToken = await h.api(
    'POST',
    '/api/orders',
    { target: 'programador', text: 'Token viejo' },
    { token: oldToken },
  );
  assert.equal(staleToken.status, 403);
  assert.equal(staleToken.json.code, 'BAD_TOKEN');

  const next = await h.api('POST', '/api/orders', { target: 'tester', text: 'Segunda orden tras reinicio' });
  assert.equal(next.status, 200);
  const after = await waitFor(async () => {
    const state = await h.getState();
    return state.messages.filter((m) => m.channel === 'tester').length === 4 &&
      state.agents.tester.status === 'terminado'
      ? state
      : null;
  }, { label: 'segunda orden tras reinicio' });
  const lastRun = startRuns(h).at(-1);
  assert.equal(lastRun.session, testerSession);
  assert.equal(lastRun.model, 'proveedor/modelo-dos');
  assert.match(
    after.messages.filter((m) => m.channel === 'tester').at(-1).text,
    new RegExp(`Sesión: ${testerSession}`),
  );

  // Simulamos un corte mientras el programador trabajaba.
  await h.close({ keep: true });
  const statePath = path.join(sharedTmp, 'data', 'state.json');
  const onDisk = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  onDisk.agents.programador.status = 'trabajando';
  onDisk.agents.programador.detail = null;
  fs.writeFileSync(statePath, JSON.stringify(onDisk));

  h = await createHarness({ tmp: sharedTmp, fakeEnv: sharedFakeEnv, env: sharedEnv });
  const recovered = await h.getState();
  assert.equal(recovered.agents.programador.status, 'error');
  assert.match(recovered.agents.programador.detail, /interrumpió/);
  assert.equal(recovered.agents.tester.status, 'terminado');
  assert.equal(recovered.messages.filter((m) => m.channel === 'tester').length, 4);
  const notice = recovered.messages.filter((m) => m.channel === 'programador').at(-1);
  assert.equal(notice.kind, 'error');
  assert.match(notice.text, /reinició el servidor/);

  const free = await h.api('POST', '/api/agents/programador/free', {});
  assert.equal(free.status, 200);
  assert.equal(free.json.agents.programador.status, 'libre');
  assert.equal(free.json.agents.programador.detail, null);
});

test('si OpenCode no puede listar modelos lo explica y no permite elegir modelos', async (t) => {
  const h = await createHarness({ fakeEnv: { FAKE_MODELS_FAIL: '1' } });
  t.after(() => h.close());

  const models = await rawHttp({ port: h.port, path: '/api/models' });
  assert.equal(models.status, 200);
  assert.deepEqual(models.json.models, []);
  assert.match(models.json.error, /fake: no hay proveedor conectado/);

  const forced = await rawHttp({ port: h.port, path: '/api/models?refresh=1' });
  assert.equal(forced.status, 200);
  assert.deepEqual(forced.json.models, []);

  const rejected = await h.api('PATCH', '/api/agents/revisor/model', { model: 'proveedor/modelo-uno' });
  assert.equal(rejected.status, 503);
  assert.equal(rejected.json.code, 'MODELS_UNAVAILABLE');

  const automatic = await h.api('PATCH', '/api/agents/revisor/model', { model: null });
  assert.equal(automatic.status, 200);

  const state = await h.getState();
  assert.equal(state.agents.revisor.status, 'libre');
  assert.equal(readJsonLines(path.join(h.fakeDir, 'runs.jsonl')).length, 0);
});
