import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../../src/app.js';
import { request, startServer } from '../support/http.js';
import { createPool } from '../../src/db.js';
import { createPostgresStore } from '../../src/store.js';

test('CRUD работает на отдельной учебной базе PostgreSQL', async () => {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется локальный DATABASE_URL.');

  const pool = createPool(connectionString);
  const store = createPostgresStore(pool);
  try {
    assert.equal(await store.ping(), true);
    await store.reset();
    assert.equal((await store.listTasks()).length, 12);

    const created = await store.createTask({
      title: 'Проверка качества',
      priority: 'high',
      categoryId: 2,
    });
    assert.ok(created.id > 34);
    assert.deepEqual(await store.getTask(created.id), created);

    const updated = await store.updateTask(created.id, { completed: true });
    assert.equal(updated.completed, true);
    assert.equal(await store.deleteTask(created.id), true);
    assert.equal(await store.getTask(created.id), null);
  } finally {
    try {
      await store.reset();
    } finally {
      await pool.end();
    }
  }
});

// КР5, задание 1: проверяем настоящий откат при нарушении внешнего ключа.
test('КР5 задание 1: ROLLBACK отменяет первое изменение', async () => {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется локальный DATABASE_URL.');
  const pool = createPool(connectionString);
  const store = createPostgresStore(pool);
  try {
    await store.reset();
    const before = await store.getTask(4);
    assert.ok(before);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      console.log('BEGIN');
      // Первое изменение должно быть выполнено до ошибки второй операции.
      const changed = await client.query(
        'UPDATE public.tasks SET title = $1 WHERE id = $2 RETURNING title',
        ['КР5: временное изменение', before.id],
      );
      assert.equal(changed.rows[0].title, 'КР5: временное изменение');
      console.log('UPDATE: задача ' + before.id + ', новое название получено');
      // Несуществующая категория нарушает внешний ключ PostgreSQL.
      await assert.rejects(
        client.query(
          'INSERT INTO public.tasks (title, priority, category_id) VALUES ($1, $2, $3)',
          ['КР5: ошибочная запись', 'low', 999],
        ),
        (error) => {
          assert.equal(error.code, '23503');
          console.log('Вторая операция отклонена: SQLSTATE 23503');
          return true;
        },
      );
    } finally {
      try {
        await client.query('ROLLBACK');
        console.log('ROLLBACK');
      } finally {
        client.release();
      }
    }
    const after = await store.getTask(before.id);
    assert.deepEqual(after, before);
    console.log('SELECT: исходное название восстановлено — ' + after.title);
  } finally {
    try {
      await store.reset();
    } finally {
      await pool.end();
    }
  }
});

// КР5, задание 2: настоящий HTTP-сервер и прямые проверки SQL после CRUD.
test('КР5 задание 2: HTTP CRUD изменяет таблицу PostgreSQL', async () => {
  const connectionString = process.env.DATABASE_URL?.trim();
  assert.ok(connectionString, 'Для test:db требуется локальный DATABASE_URL.');
  const pool = createPool(connectionString);
  const store = createPostgresStore(pool);
  let running;
  const json = (value, method = 'POST') => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  const readTask = (id) =>
    pool.query(
      'SELECT id, title, completed, priority, category_id FROM public.tasks WHERE id = $1',
      [id],
    );
  try {
    await store.reset();
    running = await startServer(createApp({ store }));
    const created = await request(
      running.origin,
      '/api/tasks',
      json({ title: 'Контрольная проверка API', priority: 'medium', categoryId: 1 }),
    );
    assert.equal(created.response.status, 201);
    const id = created.body.data.id;
    assert.deepEqual((await readTask(id)).rows, [
      {
        id,
        title: 'Контрольная проверка API',
        completed: false,
        priority: 'medium',
        category_id: 1,
      },
    ]);
    console.log('POST 201: запись найдена в таблице, ID=' + id);

    const fetched = await request(running.origin, '/api/tasks/' + id);
    assert.equal(fetched.response.status, 200);
    assert.equal(fetched.body.data.title, 'Контрольная проверка API');

    // Меняем статус и категорию через HTTP, затем сверяем строки в БД.
    const patched = await request(
      running.origin,
      '/api/tasks/' + id,
      json({ completed: true, categoryId: 2 }, 'PATCH'),
    );
    assert.equal(patched.response.status, 200);
    assert.deepEqual((await readTask(id)).rows, [
      {
        id,
        title: 'Контрольная проверка API',
        completed: true,
        priority: 'medium',
        category_id: 2,
      },
    ]);
    console.log('PATCH 200: completed=true, category_id=2 подтверждены SQL');

    const deleted = await request(running.origin, '/api/tasks/' + id, { method: 'DELETE' });
    assert.equal(deleted.response.status, 204);
    assert.equal((await readTask(id)).rowCount, 0);
    console.log('DELETE 204: SELECT вернул 0 строк');
  } finally {
    try {
      if (running) {
        await running.close();
      }
    } finally {
      try {
        await store.reset();
      } finally {
        await pool.end();
      }
    }
  }
});
