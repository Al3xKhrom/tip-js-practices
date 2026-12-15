import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
const secretKeys = new Set(['password', 'authorization', 'cookie', 'connectionstring']);

// Рекурсивное скрытие секретов, включая вложенные поля и массивы.
function redact(value) {
  if (Array.isArray(value)) {
    return value.map(redact);
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        secretKeys.has(key.toLowerCase()) ? '[REDACTED]' : redact(item),
      ]),
    );
  }
  return value;
}

export function createLogger({
  level = 'info',
  output = (line) => process.stdout.write(line),
  clock = () => new Date(),
} = {}) {
  function write(severity, event, fields = {}) {
    if (levels[severity] < levels[level]) {
      return;
    }
    output(
      JSON.stringify({
        ...redact(fields),
        timestamp: new Date(clock()).toISOString(),
        level: severity,
        event,
      }) + '\n',
    );
  }
  return Object.fromEntries(
    Object.keys(levels).map((severity) => [
      severity,
      (event, fields) => write(severity, event, fields),
    ]),
  );
}

export function requestLogger({
  logger,
  createRequestId = randomUUID,
  clock = () => performance.now(),
  slowRequestMs = 500,
}) {
  return (req, res, next) => {
    const started = clock();
    const requestId = createRequestId();
    res.setHeader('X-Request-Id', requestId);
    // В журнал попадает путь без query, а статус известен после завершения ответа.
    res.once('finish', () => {
      const fields = {
        requestId,
        method: req.method,
        path: (req.originalUrl ?? req.url).split('?')[0],
        status: res.statusCode,
        durationMs: Math.max(0, clock() - started),
      };
      logger.info('http_request', fields);
      // Вариант 5: медленный запрос отмечается отдельным WARN-событием.
      if (fields.durationMs >= slowRequestMs) {
        logger.warn('slow_request', { ...fields, thresholdMs: slowRequestMs });
      }
    });
    next();
  };
}
