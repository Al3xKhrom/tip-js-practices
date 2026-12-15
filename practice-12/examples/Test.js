import { createPool } from '../src/db.js';
import { buildListTasksQuery } from '../src/query-builders.js';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
    throw new Error('Укажите DATABASE_URL в файле practice-12/.env');
}

const pool = createPool(connectionString);

try {
    const filters = { completed: false };
    const query = buildListTasksQuery(filters);

    console.log('Фильтр:', filters);
    console.log('SQL:', query.text.trim());
    console.log('Параметры:', query.values);

    const result = await pool.query(query);
    console.log('Получено строк из PostgreSQL:', result.rowCount);
    console.table(result.rows);
} finally {
    await pool.end();
}