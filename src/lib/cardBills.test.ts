import { describe, expect, it } from 'vitest';
import type { CardBills } from './api';
import { aggregateMonthlyBills, billStatusLabel, defaultBillMonth, formatDueDay } from './cardBills';

const sampleCards: CardBills[] = [
  {
    accountId: 'c1',
    itemId: 'i1',
    institution: 'BANCO INTER',
    name: 'GOLD',
    number: '1045',
    bills: [
      {
        month: '2026-12',
        dueDate: '2026-12-12',
        amountCents: 300_000,
        status: 'paid',
        categories: [
          { category: 'food', amountCents: 120_000 },
          { category: 'transport', amountCents: 50_000 },
        ],
      },
      { month: '2027-01', dueDate: null, amountCents: 50_000, status: 'open', categories: [] },
    ],
  },
  {
    accountId: 'c2',
    itemId: 'i2',
    institution: 'Nu Pagamentos S.A.',
    name: 'gold',
    number: '9988',
    bills: [
      {
        month: '2026-12',
        dueDate: '2026-12-16',
        amountCents: 150_000,
        status: 'closed',
        categories: [
          { category: 'food', amountCents: 80_000 },
          { category: 'health', amountCents: 70_000 },
        ],
      },
      { month: '2027-02', dueDate: null, amountCents: 40_000, status: 'projected' },
    ],
  },
];

describe('cardBills', () => {
  it('consolida faturas e categorias de todos os cartões ordenadas por mês e valor', () => {
    const months = aggregateMonthlyBills(sampleCards, 'all');
    expect(months.map((m) => m.month)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(months[0].totalCents).toBe(450_000);
    expect(months[0].isFuture).toBe(false);
    expect(months[0].items.map((i) => i.accountId)).toEqual(['c1', 'c2']);
    expect(months[0].categories).toEqual([
      { id: 'food', cents: 200_000 },
      { id: 'health', cents: 70_000 },
      { id: 'transport', cents: 50_000 },
    ]);
    expect(months[1].isFuture).toBe(true);
    expect(months[2].totalCents).toBe(40_000);
    expect(months[2].categories).toEqual([]);
  });

  it('filtra faturas e categorias por um cartão específico', () => {
    const months = aggregateMonthlyBills(sampleCards, 'c2');
    expect(months.map((m) => m.month)).toEqual(['2026-12', '2027-02']);
    expect(months[0].totalCents).toBe(150_000);
    expect(months[0].categories).toEqual([
      { id: 'food', cents: 80_000 },
      { id: 'health', cents: 70_000 },
    ]);
  });

  it('seleciona o mês padrão e formata status e vencimento', () => {
    const months = aggregateMonthlyBills(sampleCards, 'all');
    expect(defaultBillMonth(months, '2026-12')).toBe('2026-12');
    expect(defaultBillMonth(months, '2026-11')).toBe('2026-12');
    expect(defaultBillMonth(months, '2027-05')).toBe('2027-02');
    expect(defaultBillMonth([], '2026-12')).toBeNull();
    expect(billStatusLabel('paid')).toBe('Paga');
    expect(billStatusLabel('projected')).toBe('Prevista');
    expect(formatDueDay('2026-12-12')).toBe('12/12');
    expect(formatDueDay(null)).toBeNull();
  });
});
