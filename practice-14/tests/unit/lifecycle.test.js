import assert from 'node:assert/strict';
import test from 'node:test';
import { createShutdown } from '../../src/lifecycle.js';

function setup({ hang = false } = {}) {
  const events = [];
  const server = {
    close(callback) {
      events.push('server.close');
      if (!hang) {
        queueMicrotask(() => callback());
      }
    },
    closeAllConnections() {
      events.push('server.forceClose');
    },
  };
  const pool = {
    async end() {
      events.push('pool.end');
    },
  };
  const logger = { info: (event) => events.push(event), error: (event) => events.push(event) };
  return {
    events,
    shutdown: createShutdown({ server, pool, logger, timeoutMs: hang ? 25 : 1000 }),
  };
}

test('shutdown прекращает приём запросов, закрывает pool и пишет итоговый лог', async () => {
  const { events, shutdown } = setup();
  await shutdown('SIGTERM');
  assert.deepEqual(events, ['server.close', 'pool.end', 'shutdown_complete']);
});

test('повторный shutdown возвращает тот же promise и не закрывает ресурсы дважды', async () => {
  const { events, shutdown } = setup();
  const first = shutdown('SIGINT');
  assert.equal(shutdown('SIGTERM'), first);
  await first;
  assert.equal(events.filter((event) => event === 'server.close').length, 1);
  assert.equal(events.filter((event) => event === 'pool.end').length, 1);
});

test('shutdown завершается ошибкой после ограниченного таймаута', async () => {
  const { events, shutdown } = setup({ hang: true });
  await assert.rejects(shutdown('SIGTERM'), /Превышено время/);
  assert.deepEqual(events, ['server.close', 'server.forceClose', 'shutdown_failed']);
});
