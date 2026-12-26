// Cálculos de apresentação para a aba Insights e para o navegador de meses do Fluxo.
// Não contém regras do jogo.

import { billKey, billName } from './billSuggestions';
import { civilDate, monthKey } from './dates';
import type { CashEntryData, SyncRecord } from './records';

export type SpendingWindowMonths = 1 | 3 | 6;
export type SpendingGroupBy = 'merchant' | 'category';

export interface SpendingSlice {
  id: string;
  label: string;
  cents: number;
  count: number;
  share: number;
  category: string;
  isRest: boolean;
}

export interface SpendingBreakdown {
  totalCents: number;
  totalCount: number;
  items: SpendingSlice[];
}

/** Avança ou volta `delta` meses a partir de uma chave "aaaa-mm". */
export function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 15, 12);
  return monthKey(date.getTime());
}

const monthTitleFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const weekdayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });

/** Ex.: "Dezembro de 2026". */
export function formatMonthTitle(key: string): string {
  const [year, month] = key.split('-').map(Number);
  const text = monthTitleFmt.format(new Date(year, month - 1, 15, 12));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const monthNameFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

/** Ex.: "dezembro". */
export function monthName(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return monthNameFmt.format(new Date(year, month - 1, 15, 12));
}

export interface DayGroup {
  dayKey: string;
  dayNumber: string;
  weekday: string;
  entries: SyncRecord<'cashEntry'>[];
}

/** Agrupa lançamentos já ordenados por dia local. */
export function groupEntriesByDay(entries: SyncRecord<'cashEntry'>[]): DayGroup[] {
  const map = new Map<string, DayGroup>();
  for (const entry of entries) {
    const dayKey = civilDate(entry.data.date);
    let group = map.get(dayKey);
    if (!group) {
      const date = new Date(entry.data.date);
      const rawWeekday = weekdayFmt.format(date);
      group = {
        dayKey,
        dayNumber: String(date.getDate()).padStart(2, '0'),
        weekday: rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1),
        entries: [],
      };
      map.set(dayKey, group);
    }
    group.entries.push(entry);
  }
  return [...map.values()];
}

export function monthTotals(entries: SyncRecord<'cashEntry'>[]): { incomeCents: number; expenseCents: number } {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const entry of entries) {
    if (entry.data.kind === 'income') incomeCents += entry.data.amountCents;
    else expenseCents += entry.data.amountCents;
  }
  return { incomeCents, expenseCents };
}

/**
 * Quebra dos maiores gastos nos últimos `months` meses (incluindo o mês de `now`),
 * agrupados por lugar/estabelecimento (`merchant`) ou por categoria (`category`).
 */
export function topSpendingBreakdown(
  entries: Pick<CashEntryData, 'title' | 'amountCents' | 'date' | 'kind' | 'category'>[],
  now: number,
  options: {
    months: SpendingWindowMonths;
    groupBy: SpendingGroupBy;
    top?: number;
    categoryTitle?: (id: string) => string;
  },
): SpendingBreakdown {
  const currentKey = monthKey(now);
  const allowedMonths = new Set<string>();
  for (let i = 0; i < options.months; i += 1) {
    allowedMonths.add(shiftMonth(currentKey, -i));
  }

  interface Bucket {
    id: string;
    label: string;
    latestDate: number;
    cents: number;
    count: number;
    category: string;
    catCounts: Map<string, { count: number; latestDate: number }>;
  }

  const buckets = new Map<string, Bucket>();
  let totalCents = 0;
  let totalCount = 0;

  for (const entry of entries) {
    if (entry.kind !== 'expense' || entry.amountCents <= 0) continue;
    if (!allowedMonths.has(monthKey(entry.date))) continue;

    totalCents += entry.amountCents;
    totalCount += 1;

    let id: string;
    let label: string;
    if (options.groupBy === 'category') {
      id = entry.category;
      label = options.categoryTitle ? options.categoryTitle(entry.category) : entry.category;
    } else {
      label = billName(entry.title) || entry.title.trim() || 'Sem descrição';
      id = billKey(entry.title) || label.toUpperCase();
    }

    let bucket = buckets.get(id);
    if (!bucket) {
      bucket = {
        id,
        label,
        latestDate: entry.date,
        cents: 0,
        count: 0,
        category: entry.category,
        catCounts: new Map(),
      };
      buckets.set(id, bucket);
    } else if (options.groupBy === 'merchant' && entry.date >= bucket.latestDate) {
      bucket.latestDate = entry.date;
      bucket.label = label;
    }

    bucket.cents += entry.amountCents;
    bucket.count += 1;

    if (options.groupBy === 'merchant') {
      const prev = bucket.catCounts.get(entry.category);
      if (prev) {
        prev.count += 1;
        if (entry.date > prev.latestDate) prev.latestDate = entry.date;
      } else {
        bucket.catCounts.set(entry.category, { count: 1, latestDate: entry.date });
      }
    }
  }

  if (totalCount === 0) {
    return { totalCents: 0, totalCount: 0, items: [] };
  }

  const resolved = [...buckets.values()].map((bucket) => {
    let category = bucket.category;
    if (options.groupBy === 'merchant') {
      let bestCount = -1;
      let bestDate = -1;
      for (const [cat, stats] of bucket.catCounts) {
        if (stats.count > bestCount || (stats.count === bestCount && stats.latestDate > bestDate)) {
          bestCount = stats.count;
          bestDate = stats.latestDate;
          category = cat;
        }
      }
    }
    return {
      id: bucket.id,
      label: bucket.label,
      cents: bucket.cents,
      count: bucket.count,
      category,
      isRest: false,
    };
  });

  resolved.sort((a, b) => b.cents - a.cents || b.count - a.count || a.label.localeCompare(b.label, 'pt-BR'));

  const top = options.top ?? 6;
  const sliced =
    resolved.length <= top
      ? resolved
      : [
          ...resolved.slice(0, top - 1),
          resolved.slice(top - 1).reduce(
            (acc, item) => ({
              id: 'rest',
              label: options.groupBy === 'category' ? 'Demais categorias' : 'Outros lugares',
              cents: acc.cents + item.cents,
              count: acc.count + item.count,
              category: 'otherExpense',
              isRest: true,
            }),
            {
              id: 'rest',
              label: options.groupBy === 'category' ? 'Demais categorias' : 'Outros lugares',
              cents: 0,
              count: 0,
              category: 'otherExpense',
              isRest: true,
            },
          ),
        ];

  return {
    totalCents,
    totalCount,
    items: sliced.map((item) => ({
      ...item,
      share: totalCents > 0 ? item.cents / totalCents : 0,
    })),
  };
}
