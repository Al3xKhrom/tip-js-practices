// Завершение выполняется один раз, даже если получены два сигнала.
export function createShutdown({ server, pool, logger, timeoutMs = 10000 }) {
  let pending;
  return function shutdown(signal) {
    if (pending) {
      return pending;
    }
    let timer;
    const close = async () => {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await pool.end();
    };
    const timeout = new Promise((_resolve, reject) => {
      timer = setTimeout(() => {
        server.closeAllConnections?.();
        reject(new Error('Превышено время завершения.'));
      }, timeoutMs);
    });
    pending = Promise.race([close(), timeout])
      .then(() => logger.info('shutdown_complete', { signal }))
      .catch((error) => {
        logger.error('shutdown_failed', { signal });
        throw error;
      })
      .finally(() => clearTimeout(timer));
    return pending;
  };
}
