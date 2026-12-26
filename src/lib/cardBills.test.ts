import { describe, expect, it } from 'vitest';
import type { CardBills } from './api';
import { aggregateMonthlyBills, billStatusLabel, defaultBillMonth, formatDueDay, missingBills } from './cardBills';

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
    expect(months[0]).toMatchObject({ closedCents: 450_000, openCents: 0, projectedCents: 0 });
    expect(months[0].items.map((i) => i.accountId)).toEqual(['c1', 'c2']);
    expect(months[0].categories).toEqual([
      { id: 'food', cents: 200_000 },
      { id: 'health', cents: 70_000 },
      { id: 'transport', cents: 50_000 },
    ]);
    expect(months[1]).toMatchObject({ closedCents: 0, openCents: 50_000, projectedCents: 0 });
    expect(months[2]).toMatchObject({ closedCents: 0, openCents: 0, projectedCents: 40_000 });
    expect(months[2].totalCents).toBe(40_000);
    expect(months[2].categories).toEqual([]);
  });

  it('filtra faturas e categorias por um cartão específico', () => {
    const months = aggregateMonthlyBills(sampleCards, 'c2');
    // Janeiro não tem fatura deste cartão: aparece zerado, sem pular o mês.
    expect(months.map((m) => [m.month, m.totalCents])).toEqual([
      ['2026-12', 150_000],
      ['2027-01', 0],
      ['2027-02', 40_000],
    ]);
    expect(months[1].items).toEqual([]);
    expect(months[0].categories).toEqual([
      { id: 'food', cents: 80_000 },
      { id: 'health', cents: 70_000 },
    ]);
  });

  it('seleciona o mês padrão e formata status e vencimento', () => {
    const months = aggregateMonthlyBills(sampleCards, 'all');
    // Abre na fatura aberta, não no mês do calendário.
    expect(defaultBillMonth(months)).toBe('2027-01');
    // Sem fatura aberta, a primeira prevista; sem prevista, a última.
    expect(defaultBillMonth(aggregateMonthlyBills(sampleCards, 'c2'))).toBe('2027-02');
    expect(defaultBillMonth(months.slice(0, 1))).toBe('2026-12');
    expect(defaultBillMonth([])).toBeNull();
    expect(billStatusLabel('paid')).toBe('Paga');
    expect(billStatusLabel('projected')).toBe('Prevista');
    expect(formatDueDay('2026-12-12')).toBe('12/12');
    expect(formatDueDay(null)).toBeNull();
  });

  it('separa o que fechou do que está aberto quando os cartões fecham em dias diferentes', () => {
    const bill = (status: string, amountCents: number) => [{ month: '2027-01', dueDate: null, amountCents, status }];
    const months = aggregateMonthlyBills(
      [
        { ...sampleCards[0], bills: bill('closed', 100_000) },
        { ...sampleCards[1], bills: bill('open', 30_000) },
      ],
      'all',
    );
    expect(months[0]).toMatchObject({ closedCents: 100_000, openCents: 30_000, projectedCents: 0, totalCents: 130_000 });
    expect(defaultBillMonth(months)).toBe('2027-01');
  });

  it('diz quais bancos ficaram fora dos totais', () => {
    const [inter, nu] = sampleCards;
    expect(missingBills({ cards: sampleCards })).toEqual([]);
    expect(
      missingBills({ cards: [{ ...inter, incomplete: true }, nu], unavailable: [{ itemId: 'x', institution: 'CAIXA' }] }),
    ).toEqual(['CAIXA', 'BANCO INTER ••1045']);
  });
});
