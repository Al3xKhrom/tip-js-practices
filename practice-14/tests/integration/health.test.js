import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { createFakeStore } from '../support/fake-store.js';
import { request, startServer } from '../support/http.js';
import { createLogger } from '../../src/logger.js';

async function withHealth(store, run) {
  const logger = createLogger({ output: () => {} });
  const running = await startServer(createApp({ store, releaseVersion: '1.0.0', logger }));
  try {
    await run(running.origin);
  } finally {
    await running.close();
  }
}

test('GET /health/live отвечает 200 без обращения к PostgreSQL', async () => {
  // Любой доступ к методам хранилища считается ошибкой.
  const store = new Proxy(
    {},
    {
      get() {
        throw new Error('Не должно быть обращения к БД');
      },
    },
  );
  await withHealth(store, async (origin) => {
    const { response, body } = await request(origin, '/health/live');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ok' });
    assert.ok(response.headers.get('x-request-id'));
  });
});

test('GET /health/ready отвечает 200 и сообщает версию при доступной базе', async () => {
  await withHealth(createFakeStore(), async (origin) => {
    const { response, body } = await request(origin, '/health/ready');
    assert.equal(response.status, 200);
    assert.deepEqual(body, { status: 'ready', version: '1.0.0' });
  });
});

test('GET /health/ready отвечает 503 без внутренних деталей при отказе базы', async () => {
  const store = createFakeStore();
  for (const ping of [
    async () => false,
    async () => {
      throw Object.assign(new Error('database detail'), { code: '08006' });
    },
  ]) {
    store.ping = ping;
    await withHealth(store, async (origin) => {
      const { response, body } = await request(origin, '/health/ready');
      assert.equal(response.status, 503);
      assert.deepEqual(body, { status: 'not_ready', version: '1.0.0' });
    });
  }
});
