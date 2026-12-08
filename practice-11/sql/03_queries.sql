-- Q1. Задачи с названиями категорий
SELECT t.id, t.title, t.completed, t.priority, c.name AS category_name
FROM public.tasks t JOIN public.categories c ON c.id = t.category_id
ORDER BY t.id;

-- Q2. Открытые задачи высокого приоритета в проекте
SELECT id, title FROM public.tasks
WHERE NOT completed AND priority = 'high' AND category_id = 2
ORDER BY id;

-- Q3. Поиск по названию
SELECT id, title FROM public.tasks WHERE title ILIKE '%ПРОВЕР%' ORDER BY id;

-- Q4. Число задач, включая пустые категории
SELECT c.id, c.name, count(t.id) AS total
FROM public.categories c LEFT JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id ORDER BY c.id;

-- Q5. Выполненные и открытые задачи по категориям
SELECT c.id, c.name, count(t.id) FILTER (WHERE t.completed) AS done,
       count(t.id) FILTER (WHERE NOT t.completed) AS open
FROM public.categories c LEFT JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id ORDER BY c.id;

-- Q6. Категории с четырьмя и более задачами
SELECT c.id, c.name, count(t.id) AS total
FROM public.categories c JOIN public.tasks t ON t.category_id = c.id
GROUP BY c.id HAVING count(t.id) >= 4 ORDER BY c.id;

-- Q7. Имена полей API
SELECT id, title, completed, priority, category_id AS "categoryId"
FROM public.tasks WHERE id = 4 ORDER BY id;

-- КР4. Все открытые задачи высокого приоритета по времени создания
SELECT id, title, priority, completed, created_at
FROM public.tasks
WHERE completed = false AND priority = 'high'
ORDER BY created_at ASC, id ASC;
