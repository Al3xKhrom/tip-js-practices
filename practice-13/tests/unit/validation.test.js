import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from '../../src/errors.js';
import { validateTaskInput } from '../../src/task-validation.js';
import { parseFilters, parsePositiveId } from '../../src/validation.js';

const categories = new Set([1, 2, 3]);

test('parsePositiveId принимает диапазон integer PostgreSQL', () => {
  assert.equal(parsePositiveId('1'), 1);
  assert.equal(parsePositiveId('2147483647'), 2147483647);
});

test('parsePositiveId отклоняет неоднозначные и недопустимые значения', () => {
  for (const value of ['0', '-1', '+1', '01', '1.0', ' 1', '2147483648', 'abc']) {
    assert.equal(parsePositiveId(value), null, value);
  }
});

test('parseFilters разбирает полный набор фильтров', () => {
  const params = new URLSearchParams({
    completed: 'false',
    priority: 'high',
    categoryId: '2',
    q: '  ПРОВЕР  ',
  });
  assert.deepEqual(parseFilters(params), {
    completed: false,
    priority: 'high',
    categoryId: 2,
    q: 'ПРОВЕР',
  });
});

test('parseFilters возвращает нейтральные значения без query', () => {
  assert.deepEqual(parseFilters(new URLSearchParams()), {
    completed: null,
    priority: null,
    categoryId: null,
    q: '',
  });
});

test('parseFilters отклоняет неизвестный и повторённый параметр', () => {
  assert.throws(
    () => parseFilters(new URLSearchParams('page=1')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
  assert.throws(
    () => parseFilters(new URLSearchParams('q=a&q=b')),
    (error) => error instanceof ApiError && error.code === 'INVALID_QUERY',
  );
});

test('validateTaskInput нормализует POST без изменения исходного объекта', () => {
  const source = { title: '  Новая задача  ', priority: 'medium', categoryId: 2 };
  const result = validateTaskInput(source, { categoryIds: categories });
  assert.deepEqual(result, { title: 'Новая задача', priority: 'medium', categoryId: 2 });
  assert.equal(source.title, '  Новая задача  ');
  assert.notEqual(result, source);
});

test('validateTaskInput сохраняет false при частичном обновлении', () => {
  assert.deepEqual(
    validateTaskInput({ completed: false }, { partial: true, categoryIds: categories }),
    { completed: false },
  );
});

// Тело запроса должно быть объектом, а не произвольным JSON-значением.
test('validateTaskInput отклоняет не-объект, массив и null', () => {
  for (const value of [null, [], 'строка', 42, new Date()]) {
    assert.throws(
      () => validateTaskInput(value, { categoryIds: categories }),
      (error) =>
        error instanceof ApiError && error.status === 400 && error.code === 'VALIDATION_ERROR',
    );
  }
});
test('validateTaskInput сообщает обязательные и неизвестные поля POST', () => {
  // У POST обязательны три поля; id назначается сервером.
  assert.throws(
    () => validateTaskInput({ id: 8, completed: true }, { categoryIds: categories }),
    (error) =>
      error instanceof ApiError &&
      error.status === 400 &&
      error.code === 'VALIDATION_ERROR' &&
      ['id', 'completed', 'title', 'priority', 'categoryId'].every((name) =>
        Object.hasOwn(error.details, name),
      ),
  );
});
test('validateTaskInput отклоняет пустой PATCH и несуществующую категорию', () => {
  const options = { partial: true, categoryIds: categories };
  for (const [value, field] of [
    [{}, 'body'],
    [{ categoryId: 999 }, 'categoryId'],
  ]) {
    assert.throws(
      () => validateTaskInput(value, options),
      (error) =>
        error instanceof ApiError &&
        error.status === 400 &&
        error.code === 'VALIDATION_ERROR' &&
        Object.hasOwn(error.details, field),
    );
  }
});
// Таблица невалидных значений проверяет именно поле, из-за которого получена ошибка.
test('validateTaskInput проверяет границы title, priority и тип completed', () => {
  const options = { partial: true, categoryIds: categories };
  const invalidCases = {
    title: ['', '  ', 'a'.repeat(101), 7],
    priority: ['urgent', 2, null],
    completed: ['false', 0, null],
    categoryId: [0, -1, 1.5, '2', 2147483648],
  };
  for (const [field, values] of Object.entries(invalidCases)) {
    for (const value of values) {
      assert.throws(
        () => validateTaskInput({ [field]: value }, options),
        (error) =>
          error instanceof ApiError &&
          error.status === 400 &&
          error.code === 'VALIDATION_ERROR' &&
          Object.hasOwn(error.details, field),
        field + ': ' + JSON.stringify(value),
      );
    }
  }
  assert.deepEqual(validateTaskInput({ title: 'a' }, options), { title: 'a' });
  assert.deepEqual(
    validateTaskInput(
      { title: 'a'.repeat(100), priority: 'medium', completed: true, categoryId: 3 },
      options,
    ),
    { title: 'a'.repeat(100), priority: 'medium', completed: true, categoryId: 3 },
  );
});
