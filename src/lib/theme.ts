// Tema do site: segue o aparelho ou fica fixo em claro ou escuro.
// As cores usam `light-dark()` no CSS; aqui só se escolhe o `color-scheme` da página por `data-theme` no <html>.
// O `index.html` aplica o tema salvo antes de desenhar, para não piscar claro ao abrir no escuro.

export type Theme = 'system' | 'light' | 'dark';

export const THEME_KEY = 'myapp.theme';
export const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Automático' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

/** Só o que importa do <html>: o `dataset`. */
type Root = { dataset: DOMStringMap };
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadTheme(storage: Storage): Theme {
  try {
    const saved = storage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(root: Root, theme: Theme): void {
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
}

export function saveTheme(storage: Storage, root: Root, theme: Theme): void {
  try {
    if (theme === 'system') storage.removeItem(THEME_KEY);
    else storage.setItem(THEME_KEY, theme);
  } catch {
    // Sem armazenamento (aba anônima): vale só até fechar.
  }
  applyTheme(root, theme);
}
