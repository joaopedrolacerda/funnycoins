import { describe, expect, it } from 'vitest';
import { applyTheme, loadTheme, saveTheme, THEME_KEY } from './theme';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('tema', () => {
  it('sem escolha salva (ou com valor estranho) segue o aparelho', () => {
    expect(loadTheme(memory())).toBe('system');
    expect(loadTheme(memory({ [THEME_KEY]: 'roxo' }))).toBe('system');
    expect(loadTheme(memory({ [THEME_KEY]: 'dark' }))).toBe('dark');
    const broken = { getItem: () => { throw new Error('bloqueado'); }, setItem() {}, removeItem() {} };
    expect(loadTheme(broken)).toBe('system');
  });

  it('salvar marca o <html> com data-theme; automático tira a marca e a chave', () => {
    const storage = memory();
    const root = { dataset: {} as DOMStringMap };
    saveTheme(storage, root, 'dark');
    expect(root.dataset.theme).toBe('dark');
    expect(storage.data.get(THEME_KEY)).toBe('dark');
    saveTheme(storage, root, 'system');
    expect('theme' in root.dataset).toBe(false);
    expect(storage.data.has(THEME_KEY)).toBe(false);
    applyTheme(root, 'light');
    expect(root.dataset.theme).toBe('light');
  });
});
