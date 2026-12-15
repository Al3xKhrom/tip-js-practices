import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Контрольная мутация варианта 5: временно убрать release и затем восстановить код.
const storeFile = new URL('../src/store.js', import.meta.url);
const root = new URL('../', import.meta.url);
const original = readFileSync(storeFile, 'utf8');
const releaseLine = '        client.release();';

function runTest() {
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-name-pattern=Вариант 5', 'tests/unit/store.test.js'],
    { cwd: root, encoding: 'utf8' },
  );
  if (result.error) {
    throw result.error;
  }
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  return result;
}

if (original.split(releaseLine).length !== 2) {
  throw new Error('В исходном store.js должна быть ровно одна строка client.release().');
}

let red;
try {
  console.log('RED: временно убираем client.release() из finally.');
  writeFileSync(
    storeFile,
    original.replace(releaseLine, '        // Контрольная мутация.\n        void client;'),
  );
  red = runTest();
} finally {
  // Исходный файл возвращается даже при ошибке запуска теста.
  writeFileSync(storeFile, original);
}

console.log('\nGREEN: исходная строка client.release() восстановлена.');
const green = runTest();

if (
  red.status !== 1 ||
  !red.stdout.includes('Подключение должно освобождаться даже после ошибки отката') ||
  green.status !== 0
) {
  console.error('Контрольная проверка не подтвердила ожидаемый результат.');
  process.exitCode = 1;
} else {
  console.log('Вариант 5 подтверждён: RED — fail, GREEN — pass. Исходный код восстановлен.');
}
