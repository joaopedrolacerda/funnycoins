// Cálculos de apresentação para a aba Insights e para o navegador de meses do Fluxo.
// Não contém regras do jogo.

import { civilDate, monthKey } from './dates';
import type { CashEntryData, SyncRecord } from './records';

export interface CategoryDiffSlice {
  id: string;
  cents: number;
  previousCents: number;
  /** Variação percentual em relação ao mesmo período do mês passado (null se mês passado foi 0). */
  diffPct: number | null;
}

/**
 * Gastos do mês de `now` por categoria, comparados com o mesmo período (dia 1 até o dia de `now`)
 * do mês anterior.
 */
export function expensesByCategoryWithDiff(
  entries: Pick<CashEntryData, 'amountCents' | 'date' | 'kind' | 'category'>[],
  now: number,
  top = 6,
): CategoryDiffSlice[] {
  const today = new Date(now);
  const currentKey = monthKey(now);
  const dayLimit = today.getDate();
  const prevDate = new Date(today.getFullYear(), today.getMonth() - 1, 15, 12);
  const prevKey = monthKey(prevDate.getTime());

  const currentTotals = new Map<string, number>();
  const prevTotals = new Map<string, number>();

  for (const entry of entries) {
    if (entry.kind !== 'expense') continue;
    const key = monthKey(entry.date);
    if (key === currentKey) {
      currentTotals.set(entry.category, (currentTotals.get(entry.category) ?? 0) + entry.amountCents);
    } else if (key === prevKey && new Date(entry.date).getDate() <= dayLimit) {
      prevTotals.set(entry.category, (prevTotals.get(entry.category) ?? 0) + entry.amountCents);
    }
  }

  const calcDiff = (curr: number, prev: number) => (prev > 0 ? Math.round(((curr - prev) / prev) * 100) : null);

  const sorted = [...currentTotals]
    .map(([id, cents]) => {
      const previousCents = prevTotals.get(id) ?? 0;
      return { id, cents, previousCents, diffPct: calcDiff(cents, previousCents) };
    })
    .sort((a, b) => b.cents - a.cents);

  if (sorted.length <= top) return sorted;
  const head = sorted.slice(0, top - 1);
  const tail = sorted.slice(top - 1);
  const restCents = tail.reduce((sum, item) => sum + item.cents, 0);
  const restPrev = tail.reduce((sum, item) => sum + item.previousCents, 0);
  return [...head, { id: 'rest', cents: restCents, previousCents: restPrev, diffPct: calcDiff(restCents, restPrev) }];
}

/** Maiores gastos individuais do mês de `now`. */
export function topExpensesOfMonth(
  entries: SyncRecord<'cashEntry'>[],
  now: number,
  limit = 5,
): SyncRecord<'cashEntry'>[] {
  const key = monthKey(now);
  return entries
    .filter((entry) => entry.data.kind === 'expense' && monthKey(entry.data.date) === key)
    .toSorted((a, b) => b.data.amountCents - a.data.amountCents)
    .slice(0, limit);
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

/** Taxa de poupança do mês (em %), ou null quando não há entradas. */
export function savingsRate(incomeCents: number, expenseCents: number): number | null {
  if (incomeCents <= 0) return null;
  return Math.round(((incomeCents - expenseCents) / incomeCents) * 100);
}
