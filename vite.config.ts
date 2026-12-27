/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages: игра живёт по адресу /glassdeep/, dev-сервер — в корне, vite preview — как на Pages.
  base: command === 'build' || isPreview ? '/glassdeep/' : '/',
  build: { chunkSizeWarningLimit: 2000 },
  // Тесты прогоняют мир целиком. На загруженной машине это дольше обычных пяти секунд.
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'], testTimeout: 60_000 },
}));
