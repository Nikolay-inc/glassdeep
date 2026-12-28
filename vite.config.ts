/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { version } from './package.json';

/** Номер сборки — число коммитов. Без git (архив) — ноль. */
const build = (): string => {
  try {
    return execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '0';
  }
};

export default defineConfig(({ command, isPreview, mode }) => ({
  // GitHub Pages: игра живёт по адресу /glassdeep/, dev-сервер — в корне, vite preview — как на Pages. В приложении пути относительные.
  base: mode === 'app' ? './' : command === 'build' || isPreview ? '/glassdeep/' : '/',
  define: { __VERSION__: JSON.stringify(`${version} (${build()})`) },
  build: { chunkSizeWarningLimit: 2000 },
  // Сборки приложений и материалы магазинов игру в браузере не перезагружают.
  server: { watch: { ignored: ['**/android/**', '**/ios/**', '**/artifacts/**', '**/docs/**'] } },
  // Тесты прогоняют мир целиком. На загруженной машине это дольше обычных пяти секунд.
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 60_000 },
}));
