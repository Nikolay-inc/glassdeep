import { afterEach } from 'vitest';

// Тесты физики считают без пауз десятки секунд. Между ними отпускаем поток,
// иначе Vitest не дождётся ответа и завершится с ошибкой, хотя все тесты прошли.
afterEach(() => new Promise<void>((done) => void setImmediate(done)));
