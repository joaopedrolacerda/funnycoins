// Paginação por rolagem: as listas longas (1.200+ lançamentos dos bancos) mostram um pedaço e crescem ao rolar.

export const PAGE_SIZE = 50;

/** Quantos itens mostrar depois de pedir mais uma página, sem passar do total. */
export function nextLimit(limit: number, total: number, step = PAGE_SIZE): number {
  return Math.min(Math.max(limit, 0) + step, Math.max(total, 0));
}

/**
 * Ação do Svelte: chama `onvisible` quando o elemento chega perto da tela (400px antes).
 * Sem IntersectionObserver (navegador antigo, testes), não faz nada: o botão "Mostrar mais" continua funcionando.
 */
export function whenVisible(node: Element, onvisible: () => void) {
  if (typeof IntersectionObserver === 'undefined') return {};
  const observer = new IntersectionObserver(
    (items) => {
      if (items.some((item) => item.isIntersecting)) onvisible();
    },
    { rootMargin: '400px 0px' },
  );
  observer.observe(node);
  return { destroy: () => observer.disconnect() };
}
