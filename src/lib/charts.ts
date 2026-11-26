// Números dos gráficos da casa do bichinho. Só somas dos lançamentos: nenhuma regra do jogo aqui.

import { monthKey } from './dates';

export interface CashEntryLike {
  amountCents: number;
  date: number;
  kind: 'income' | 'expense';
  category: string;
}

export interface MonthFlow {
  /** "aaaa-mm" */
  key: string;
  /** Ex.: "nov" */
  label: string;
  /** Ex.: "novembro de 2026" */
  longLabel: string;
  incomeCents: number;
  expenseCents: number;
}

const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const longMonth = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

/** Entradas e saídas dos últimos `months` meses, do mais antigo para o atual (meses vazios entram com zero). */
export function monthlyFlow(entries: CashEntryLike[], now: number, months = 6): MonthFlow[] {
  const today = new Date(now);
  const list: MonthFlow[] = [];
  for (let back = months - 1; back >= 0; back -= 1) {
    const day = new Date(today.getFullYear(), today.getMonth() - back, 15, 12);
    list.push({
      key: monthKey(day.getTime()),
      label: shortMonth.format(day).replace('.', ''),
      longLabel: longMonth.format(day),
      incomeCents: 0,
      expenseCents: 0,
    });
  }
  const byKey = new Map(list.map((month) => [month.key, month]));
  for (const entry of entries) {
    const month = byKey.get(monthKey(entry.date));
    if (!month) continue;
    if (entry.kind === 'income') month.incomeCents += entry.amountCents;
    else month.expenseCents += entry.amountCents;
  }
  return list;
}

export interface CategorySlice {
  /** Categoria do jogo, ou "rest" para o que foi juntado em "Demais categorias". */
  id: string;
  cents: number;
}

/**
 * Gastos do mês de `now` por categoria, do maior para o menor.
 * Passando de `top` categorias, as menores viram uma só ("rest", mostrada como "Demais categorias").
 */
export function expensesByCategory(entries: CashEntryLike[], now: number, top = 5): CategorySlice[] {
  const key = monthKey(now);
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind !== 'expense' || monthKey(entry.date) !== key) continue;
    totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amountCents);
  }
  const sorted = [...totals].map(([id, cents]) => ({ id, cents })).sort((a, b) => b.cents - a.cents);
  if (sorted.length <= top) return sorted;
  const rest = sorted.slice(top - 1).reduce((sum, slice) => sum + slice.cents, 0);
  return [...sorted.slice(0, top - 1), { id: 'rest', cents: rest }];
}

/** Topo "redondo" do eixo: 1, 2 ou 5 vezes uma potência de 10, acima do maior valor. */
export function niceMax(cents: number): number {
  if (cents <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(cents));
  const step = [1, 2, 5, 10].find((factor) => factor * power >= cents) ?? 10;
  return step * power;
}

/** Valor curto para o eixo: "R$ 0", "R$ 500", "R$ 2 mil", "R$ 1,5 mi". */
export function compactBrl(cents: number): string {
  const reais = cents / 100;
  if (reais >= 1_000_000) return `R$ ${(reais / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (reais >= 1_000) return `R$ ${(reais / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return `R$ ${Math.round(reais).toLocaleString('pt-BR')}`;
}

export interface MonthPace {
  /** Dia de hoje no mês (1 a 31). */
  today: number;
  /** Dias do mês atual. */
  daysInMonth: number;
  /** Gasto acumulado até o fim de cada dia do mês atual, do dia 1 até hoje. */
  current: number[];
  /** Gasto acumulado até o fim de cada dia do mês passado, do dia 1 ao último. */
  previous: number[];
  /** Ex.: "outubro" */
  previousName: string;
}

const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

function cumulativeByDay(entries: CashEntryLike[], year: number, month: number, days: number): number[] {
  const daily = new Array<number>(days).fill(0);
  for (const entry of entries) {
    if (entry.kind !== 'expense') continue;
    const date = new Date(entry.date);
    if (date.getFullYear() !== year || date.getMonth() !== month) continue;
    daily[date.getDate() - 1] += entry.amountCents;
  }
  let sum = 0;
  return daily.map((cents) => (sum += cents));
}

/** Gasto acumulado dia a dia neste mês e no mês passado, para comparar o ritmo. */
export function monthPace(entries: CashEntryLike[], now: number): MonthPace {
  const today = new Date(now);
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prev = new Date(year, month - 1, 15, 12);
  const prevDays = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
  return {
    today: today.getDate(),
    daysInMonth,
    current: cumulativeByDay(entries, year, month, daysInMonth).slice(0, today.getDate()),
    previous: cumulativeByDay(entries, prev.getFullYear(), prev.getMonth(), prevDays),
    previousName: monthName.format(prev),
  };
}

/** Gasto do mês passado até o mesmo dia de hoje (ou até o último dia, se o mês passado foi mais curto). */
export function previousSameDay(pace: MonthPace): number {
  if (pace.previous.length === 0) return 0;
  return pace.previous[Math.min(pace.today, pace.previous.length) - 1];
}
