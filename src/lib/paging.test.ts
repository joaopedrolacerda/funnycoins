import { describe, expect, it } from 'vitest';
import { nextLimit, PAGE_SIZE, whenVisible } from './paging';

describe('paginação por rolagem', () => {
  it('cresce uma página por vez sem passar do total', () => {
    expect(nextLimit(PAGE_SIZE, 1280)).toBe(100);
    expect(nextLimit(1250, 1280)).toBe(1280);
    expect(nextLimit(1280, 1280)).toBe(1280);
    expect(nextLimit(0, 10, 50)).toBe(10);
    expect(nextLimit(-5, -1)).toBe(0);
  });

  it('sem IntersectionObserver, a ação não quebra', () => {
    expect(whenVisible({} as Element, () => undefined)).toEqual({});
  });
});
