import { buildListTasksQuery } from '../src/query-builders.js';

const filters = { completed: false };
const { text, values } = buildListTasksQuery(filters);
console.log('Фильтр:', filters);
console.log(text.trim());
console.log('Параметры:', values);
