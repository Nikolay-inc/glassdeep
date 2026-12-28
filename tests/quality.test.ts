import { describe, expect, it } from 'vitest';
import { QualityPicker } from '../src/view/mine/quality';

const probed = (ms: number): QualityPicker => {
  const q = new QualityPicker();
  for (let i = 0; q.probing && i < 200; i++) q.probe(i < 10 ? 300 : ms);
  return q;
};
const run = (q: QualityPicker, ms: number, seconds: number): void => {
  for (let t = 0; t < seconds * 1000; t += ms) q.frame(ms);
};

describe('выбор качества', () => {
  it('по первым кадрам, без учёта сборки шейдеров', () => {
    expect(probed(8).level).toBe('high');
    expect(probed(18).level).toBe('medium');
    expect(probed(60).level).toBe('low');
  });

  it('проседает — шаг вниз, но не из-за одного плохого окна', () => {
    const q = probed(8);
    run(q, 30, 2.1);
    expect(q.level).toBe('high');
    run(q, 16.7, 4.2);
    run(q, 30, 4.2);
    expect(q.level).toBe('medium');
    run(q, 30, 20);
    expect(q.level).toBe('low');
  });

  it('свёрнутая вкладка и ровные 60 кадров уровень не меняют', () => {
    const q = probed(8);
    run(q, 1000, 60);
    run(q, 16.7, 20);
    expect(q.level).toBe('high');
  });

  it('ручной выбор не трогает', () => {
    const q = new QualityPicker('medium');
    expect(q.probing).toBe(false);
    run(q, 60, 20);
    expect(q.level).toBe('medium');
  });
});
