import { Router } from 'express';

export function createHealthRouter({ store, releaseVersion }) {
  const router = Router();
  // Liveness проверяет только доступность процесса.
  router.get('/live', (_req, res) => res.json({ status: 'ok' }));
  router.get('/ready', async (_req, res) => {
    try {
      if (await store.ping()) {
        return res.json({ status: 'ready', version: releaseVersion });
      }
    } catch {
      // Ошибки драйвера не должны попадать в HTTP-ответ.
    }
    res.status(503).json({ status: 'not_ready', version: releaseVersion });
  });
  return router;
}
