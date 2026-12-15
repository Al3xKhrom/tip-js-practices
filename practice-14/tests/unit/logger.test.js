import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { createLogger, requestLogger } from '../../src/logger.js';
import { readConfig } from '../../src/config.js';

function setup(level = 'info') {
  const lines = [];
  const logger = createLogger({
    level,
    output: (line) => lines.push(line),
    clock: () => new Date('2026-01-01T00:00:00Z'),
  });
  return { logger, lines, records: () => lines.map((line) => JSON.parse(line)) };
}

function simulate(logger, elapsed, slowRequestMs = 500) {
  const res = new EventEmitter();
  const headers = {};
  res.setHeader = (key, value) => {
    headers[key] = value;
  };
  res.statusCode = 201;
  const times = [100, 100 + elapsed];
  let nextCalled = false;
  requestLogger({
    logger,
    createRequestId: () => 'request-123',
    clock: () => times.shift(),
    slowRequestMs,
  })({ method: 'POST', originalUrl: '/api/tasks?secret=hidden' }, res, () => {
    nextCalled = true;
  });
  res.emit('finish');
  return { headers, nextCalled };
}

test('logger пишет одну JSON-запись с обязательными полями', () => {
  const { logger, lines, records } = setup();
  logger.info('server_started', { port: 5505 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].split('\n').length, 2);
  assert.deepEqual(records()[0], {
    timestamp: '2026-01-01T00:00:00.000Z',
    level: 'info',
    event: 'server_started',
    port: 5505,
  });
});

test('logger отбрасывает события ниже настроенного уровня', () => {
  const { logger, records } = setup('warn');
  logger.debug('debug');
  logger.info('info');
  logger.warn('warning');
  logger.error('error');
  assert.deepEqual(
    records().map((entry) => entry.level),
    ['warn', 'error'],
  );
});

test('logger скрывает password, authorization, cookie и connectionString', () => {
  const { logger, lines, records } = setup();
  logger.info('test', {
    Password: 'pass123',
    nested: { AUTHORIZATION: 'Bearer xyz', data: [{ Cookie: 'private' }] },
    connectionString: 'secreturl',
  });
  assert.equal(records()[0].Password, '[REDACTED]');
  assert.equal(records()[0].nested.AUTHORIZATION, '[REDACTED]');
  assert.equal(records()[0].nested.data[0].Cookie, '[REDACTED]');
  assert.equal(records()[0].connectionString, '[REDACTED]');
  for (const secret of ['pass123', 'Bearer xyz', 'private', 'secreturl']) {
    assert.equal(lines[0].includes(secret), false);
  }
});

test('requestLogger возвращает X-Request-Id и фиксирует метод, путь, статус и durationMs', () => {
  const { logger, records } = setup();
  const { headers, nextCalled } = simulate(logger, 20);
  assert.equal(headers['X-Request-Id'], 'request-123');
  assert.equal(nextCalled, true);
  assert.deepEqual(records()[0], {
    event: 'http_request',
    level: 'info',
    timestamp: '2026-01-01T00:00:00.000Z',
    requestId: 'request-123',
    method: 'POST',
    path: '/api/tasks',
    status: 201,
    durationMs: 20,
  });
});

// Вариант 5: проверяем настраиваемый порог и отдельный WARN.
test('Вариант 5: медленный запрос записывается отдельным событием warn', () => {
  const config = readConfig({ DATABASE_URL: 'postgresql://example', SLOW_REQUEST_MS: '100' });
  assert.equal(config.slowRequestMs, 100);
  for (const value of ['0', 'a', '1.5', '99999999999999999999']) {
    assert.throws(
      () => readConfig({ DATABASE_URL: 'postgresql://example', SLOW_REQUEST_MS: value }),
      /SLOW_REQUEST_MS/,
    );
  }
  const { logger, records } = setup();
  simulate(logger, 99, config.slowRequestMs);
  simulate(logger, 100, config.slowRequestMs);
  assert.deepEqual(
    records().map((entry) => entry.event),
    ['http_request', 'http_request', 'slow_request'],
  );
  const slow = records().at(-1);
  assert.equal(slow.level, 'warn');
  assert.equal(slow.durationMs, 100);
  assert.equal(slow.thresholdMs, 100);
  assert.equal(slow.requestId, 'request-123');
});
