import type { CashEntryData, SyncRecord } from './records';

export type KindFilter = 'all' | 'income' | 'expense';

/** Filtra lançamentos por texto (título ou categoria) e tipo (entrada/saída). */
export function filterEntries(
  entries: SyncRecord<'cashEntry'>[],
  query: string,
  kind: KindFilter,
  categoryTitle: (id: string) => string = (id) => id,
): SyncRecord<'cashEntry'>[] {
  const normalized = query.trim().toLowerCase();
  return entries.filter((entry) => {
    const data: CashEntryData = entry.data;
    if (kind !== 'all' && data.kind !== kind) return false;
    if (!normalized) return true;
    const title = data.title.toLowerCase();
    const cat = categoryTitle(data.category).toLowerCase();
    return title.includes(normalized) || cat.includes(normalized);
  });
}
