-- Вариант 5. Категории с двумя и более выполненными задачами
SELECT c.name, count(*) AS completed_count
FROM public.categories c JOIN public.tasks t ON t.category_id = c.id
WHERE t.completed
GROUP BY c.id HAVING count(*) >= 2 ORDER BY c.id;
