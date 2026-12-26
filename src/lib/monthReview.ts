// Resumo de um mês para a Visão geral dos Insights: quanto sobrou, o que mudou e as compras por trás.
// Só somas dos lançamentos: nenhuma regra do jogo aqui.

import { billKey, billName, suggestBills, type MatchedBill } from './billSuggestions';
import { monthKey } from './dates';
import { monthTotals, shiftMonth, type SpendingGroupBy } from './insights';
import type { SyncRecord } from './records';

type Entry = SyncRecord<'cashEntry'>;

/** Variação menor que isso não aparece em "O que mudou". */
const MIN_DIFF_CENTS = 5_000;
const MIN_DIFF_SHARE = 0.15;
const MAX_CHANGES = 4;
/** Conta que apareceu há no máximo tantos meses é nova. */
const NEW_BILL_MONTHS = 3;

export type MonthChange =
  /** `place` é o lugar que mais puxou a variação. */
  | { kind: 'category'; id: string; diffCents: number; place: string | null }
  | { kind: 'newBill'; id: string; name: string; amountCents: number };

export interface MonthReview {
  month: string;
  previousMonth: string;
  isCurrent: boolean;
  /** Dia do corte: hoje no mês atual, 31 nos meses que já acabaram. */
  day: number;
  netCents: number;
  expenseCents: number;
  /** Gasto a mais (positivo) ou a menos que no mês anterior, no mesmo período. */
  expenseDiffCents: number;
  hasPrevious: boolean;
  /** Lançamentos do mês e do mês anterior, já no mesmo período. */
  current: Entry[];
  previous: Entry[];
  changes: MonthChange[];
}

function sumBy(entries: Entry[], keyOf: (entry: Entry) => string): Map<string, number> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const key = keyOf(entry);
    totals.set(key, (totals.get(key) ?? 0) + entry.data.amountCents);
  }
  return totals;
}

const isExpense = (entry: Entry) => entry.data.kind === 'expense';
/** Mesma chave de `topSpendingBreakdown`: junta o mesmo lugar escrito de formas diferentes. */
const placeKey = (entry: Entry) =>
  billKey(entry.data.title) || (billName(entry.data.title) || entry.data.title.trim() || 'Sem descrição').toUpperCase();

/** Diferença de cada chave entre os dois períodos, da maior para a menor em valor absoluto. */
function diffs(current: Entry[], previous: Entry[], keyOf: (entry: Entry) => string) {
  const now = sumBy(current, keyOf);
  const before = sumBy(previous, keyOf);
  return [...new Set([...now.keys(), ...before.keys()])]
    .map((id) => ({ id, before: before.get(id) ?? 0, diffCents: (now.get(id) ?? 0) - (before.get(id) ?? 0) }))
    .toSorted((a, b) => Math.abs(b.diffCents) - Math.abs(a.diffCents));
}

function categoryChanges(current: Entry[], previous: Entry[]): MonthChange[] {
  return diffs(current, previous, (entry) => entry.data.category)
    .filter(({ before, diffCents }) => Math.abs(diffCents) >= Math.max(MIN_DIFF_CENTS, before * MIN_DIFF_SHARE))
    .map(({ id, diffCents }) => {
      const inCategory = (entry: Entry) => entry.data.category === id;
      const both = [...current.filter(inCategory), ...previous.filter(inCategory)];
      const top = diffs(current.filter(inCategory), previous.filter(inCategory), placeKey).find(
        (place) => Math.sign(place.diffCents) === Math.sign(diffCents),
      );
      const entry = top && both.find((item) => placeKey(item) === top.id);
      return { kind: 'category', id, diffCents, place: entry ? billName(entry.data.title) : null };
    });
}

export interface KnownBills {
  bills?: MatchedBill[];
  ignored?: string[];
}

/** Maior conta que passou a se repetir todo mês há pouco tempo e ainda não foi cadastrada nem ignorada. */
function newBill(entries: Entry[], month: string, until: number, known: KnownBills): MonthChange | null {
  const months = entries.map((entry) => monthKey(entry.data.date)).toSorted();
  const oldest = shiftMonth(month, 1 - NEW_BILL_MONTHS);
  // Compra parcelada também se repete, mas acaba: não é conta.
  const candidates = entries.filter((entry) => !/\d+\/\d+\s*$/.test(entry.data.title)).map((entry) => entry.data);
  const found = suggestBills(candidates, known.bills ?? [], until, known.ignored ?? []).find(({ key }) => {
    const first = candidates
      .filter((data) => data.kind === 'expense' && billKey(data.title) === key)
      .map((data) => monthKey(data.date))
      .toSorted()[0];
    // Sem histórico anterior não dá para saber se é nova ou se os dados é que começam ali.
    return first >= oldest && months[0] < first;
  });
  return found ? { kind: 'newBill', id: found.key, name: found.name, amountCents: found.amountCents } : null;
}

export function reviewMonth(entries: Entry[], month: string, now: number, known: KnownBills = {}): MonthReview {
  const isCurrent = month === monthKey(now);
  const day = isCurrent ? new Date(now).getDate() : 31;
  const previousMonth = shiftMonth(month, -1);
  const until = (key: string) =>
    entries.filter(({ data }) => monthKey(data.date) === key && new Date(data.date).getDate() <= day);

  const current = until(month);
  const previous = until(previousMonth);
  const totals = monthTotals(current);
  const hasPrevious = entries.some((entry) => monthKey(entry.data.date) === previousMonth);

  let changes: MonthChange[] = [];
  if (hasPrevious) {
    const [year, number] = month.split('-').map(Number);
    const endOfMonth = new Date(year, number, 0, 23, 59, 59).getTime();
    const bill = newBill(entries, month, isCurrent ? now : endOfMonth, known);
    changes = categoryChanges(current.filter(isExpense), previous.filter(isExpense)).slice(0, MAX_CHANGES - (bill ? 1 : 0));
    if (bill) changes.push(bill);
  }

  return {
    month,
    previousMonth,
    isCurrent,
    day,
    netCents: totals.incomeCents - totals.expenseCents,
    expenseCents: totals.expenseCents,
    expenseDiffCents: totals.expenseCents - monthTotals(previous).expenseCents,
    hasPrevious,
    current,
    previous,
    changes,
  };
}

/** Gastos de uma categoria ou lugar, do maior para o menor. Em `rest`, os que não estão em `shown`. */
export function purchasesOf(entries: Entry[], groupBy: SpendingGroupBy, id: string, shown: string[] = []): Entry[] {
  const keyOf = groupBy === 'category' ? (entry: Entry) => entry.data.category : placeKey;
  return entries
    .filter((entry) => isExpense(entry) && (id === 'rest' ? !shown.includes(keyOf(entry)) : keyOf(entry) === id))
    .toSorted((a, b) => b.data.amountCents - a.data.amountCents);
}

/** Primeiro mês com lançamento: até onde o seletor volta. */
export function firstMonth(entries: Entry[], now: number): string {
  return entries.reduce((first, entry) => {
    const key = monthKey(entry.data.date);
    return key < first ? key : first;
  }, monthKey(now));
}
