// Agregação das faturas mensais de cartão (histórico fechado + projeção de parcelas + categorias).

import type { BankBillsResponse, CardBills } from './api';
import { bankColor } from './bankWallet';
import { formatMonthTitle } from './insights';

export interface MonthBillCardItem {
  accountId: string;
  institution: string;
  name: string;
  number: string | null;
  color: string;
  amountCents: number;
  status: 'paid' | 'closed' | 'open' | 'projected' | string;
  dueDate: string | null;
}

export interface MonthBillCategory {
  id: string;
  cents: number;
}

export interface MonthBillSummary {
  /** "YYYY-MM" */
  month: string;
  /** Ex.: "dez/26" */
  shortLabel: string;
  /** Ex.: "Dezembro de 2026" */
  longLabel: string;
  totalCents: number;
  /** Partes do total. No mesmo mês, um cartão pode já ter fechado e outro não. */
  closedCents: number;
  openCents: number;
  projectedCents: number;
  items: MonthBillCardItem[];
  categories: MonthBillCategory[];
}

const shortMonthFmt = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

function shortLabel(month: string): string {
  const [year, m] = month.split('-').map(Number);
  const name = shortMonthFmt.format(new Date(year, m - 1, 15, 12)).replace('.', '');
  return `${name}/${String(year).slice(-2)}`;
}

function nextMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

/** Agrupa faturas por mês, sem pular meses vazios, para todos os cartões ou para um cartão específico. */
export function aggregateMonthlyBills(cards: CardBills[], selectedAccountId: string | 'all'): MonthBillSummary[] {
  const filtered = selectedAccountId === 'all' ? cards : cards.filter((c) => c.accountId === selectedAccountId);
  const colorByItem = new Map<string, string>();
  const colorOf = (itemId: string, institution: string) => {
    let color = colorByItem.get(itemId);
    if (!color) {
      color = bankColor(institution, colorByItem.size);
      colorByItem.set(itemId, color);
    }
    return color;
  };

  const map = new Map<string, MonthBillCardItem[]>();
  const catMap = new Map<string, Map<string, number>>();
  for (const card of filtered) {
    const color = colorOf(card.itemId, card.institution);
    for (const bill of card.bills) {
      const list = map.get(bill.month) ?? [];
      list.push({
        accountId: card.accountId,
        institution: card.institution,
        name: card.name,
        number: card.number,
        color,
        amountCents: bill.amountCents,
        status: bill.status,
        dueDate: bill.dueDate,
      });
      map.set(bill.month, list);

      if (bill.categories && bill.categories.length > 0) {
        const monthCats = catMap.get(bill.month) ?? new Map<string, number>();
        for (const cat of bill.categories) {
          monthCats.set(cat.category, (monthCats.get(cat.category) ?? 0) + cat.amountCents);
        }
        catMap.set(bill.month, monthCats);
      }
    }
  }

  const known = [...map.keys()].toSorted();
  const last = known.at(-1);
  if (last) {
    for (let month = known[0]; month < last; month = nextMonth(month)) {
      if (!map.has(month)) map.set(month, []);
    }
  }

  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, items]) => {
      const sorted = items.toSorted((a, b) => b.amountCents - a.amountCents);
      const sum = (list: MonthBillCardItem[]) => list.reduce((total, item) => total + item.amountCents, 0);
      const openCents = sum(sorted.filter((item) => item.status === 'open'));
      const projectedCents = sum(sorted.filter((item) => item.status === 'projected'));
      const totalCents = sum(sorted);
      const categories = [...(catMap.get(month)?.entries() ?? [])]
        .map(([id, cents]) => ({ id, cents }))
        .toSorted((a, b) => b.cents - a.cents);
      return {
        month,
        shortLabel: shortLabel(month),
        longLabel: formatMonthTitle(month),
        totalCents,
        closedCents: totalCents - openCents - projectedCents,
        openCents,
        projectedCents,
        items: sorted,
        categories,
      };
    });
}

/** Escolhe o mês inicial: o primeiro com fatura aberta, senão o primeiro previsto, senão o último. */
export function defaultBillMonth(months: MonthBillSummary[]): string | null {
  const has = (status: string) => months.find((m) => m.items.some((item) => item.status === status));
  return (has('open') ?? has('projected') ?? months.at(-1))?.month ?? null;
}

export function billStatusLabel(status: string): string {
  if (status === 'paid') return 'Paga';
  if (status === 'closed') return 'Fechada';
  if (status === 'open') return 'Em aberto';
  if (status === 'projected') return 'Prevista';
  return status;
}

/** Formata "YYYY-MM-DD" para "DD/MM". */
export function formatDueDay(dueDate: string | null): string | null {
  if (!dueDate || dueDate.length < 10) return null;
  return `${dueDate.slice(8, 10)}/${dueDate.slice(5, 7)}`;
}

/** Bancos e cartões que ficaram fora dos totais porque a busca falhou. */
export function missingBills(response: BankBillsResponse): string[] {
  const cards = response.cards
    .filter((card) => card.incomplete)
    .map((card) => (card.number ? `${card.institution} ••${card.number.slice(-4)}` : card.institution));
  return [...(response.unavailable ?? []).map((bank) => bank.institution), ...cards];
}
