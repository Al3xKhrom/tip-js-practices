
export const taskColumns = `
  id,
  title,
  completed,
  priority,
  category_id AS "categoryId"`;

// В LIKE/ILIKE символы %, _ и \ имеют специальный смысл. API ПР10 выполнял
// буквальный поиск подстроки, поэтому перед добавлением % их нужно экранировать.
export function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function buildListTasksQuery(filters = {}) {
  const values = [];
  const conditions = [];
  const fields = { completed: 'completed', priority: 'priority', categoryId: 'category_id' };
  for (const [key, column] of Object.entries(fields)) {
    if (filters[key] == null) continue;
    values.push(filters[key]);
    conditions.push(`${column} = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${escapeLikePattern(filters.q)}%`);
    conditions.push(`title ILIKE $${values.length} ESCAPE '\\'`);
  }
  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  return { text: `SELECT ${taskColumns} FROM public.tasks${where} ORDER BY id`, values };
}

export function buildUpdateTaskQuery(id, changes) {
  const fields = { title: 'title', completed: 'completed', priority: 'priority', categoryId: 'category_id' };
  const keys = Object.keys(changes);
  if (!keys.length || keys.some(key => !Object.hasOwn(fields, key))) {
    throw new Error('Проверьте набор изменяемых полей.');
  }
  const values = [];
  const setters = [];
  for (const [key, column] of Object.entries(fields)) {
    if (!Object.hasOwn(changes, key)) continue;
    values.push(changes[key]);
    setters.push(`${column} = $${values.length}`);
  }
  values.push(id);
  const text = `UPDATE public.tasks SET ${setters.join(', ')}
    WHERE id = $${values.length} RETURNING ${taskColumns}`;
  return { text, values };
}
