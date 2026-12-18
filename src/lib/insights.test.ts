import { describe, expect, it } from 'vitest';
import {
  expensesByCategoryWithDiff,
  formatMonthTitle,
  groupEntriesByDay,
  monthTotals,
  savingsRate,
  shiftMonth,
  topExpensesOfMonth,
  topSpendingBreakdown,
} from './insights';
import type { SyncRecord } from './records';

const d = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

function entry(
  id: string,
  title: string,
  kind: 'income' | 'expense',
  category: string,
  amountCents: number,
  iso: string,
): SyncRecord<'cashEntry'> {
  return { id, kind: 'cashEntry', updatedAt: 1, data: { title, kind, category, amountCents, date: d(iso) } };
}

describe('insights', () => {
  it('calcula variação percentual por categoria contra o mesmo período do mês passado', () => {
    const now = d('2026-12-15');
    const list = [
      entry('1', 'Aluguel', 'expense', 'housing', 200_000, '2026-12-05'),
      entry('2', 'Aluguel', 'expense', 'housing', 200_000, '2026-11-05'),
      entry('3', 'Mercado', 'expense', 'food', 150_000, '2026-12-10'),
      entry('4', 'Mercado', 'expense', 'food', 100_000, '2026-11-10'),
      // Depois do dia 15 no mês anterior não entra na comparação do mesmo período.
      entry('5', 'Mercado fim do mês', 'expense', 'food', 300_000, '2026-11-28'),
      entry('6', 'Cinema', 'expense', 'leisure', 5_000, '2026-12-12'),
    ].map((e) => e.data);

    const slices = expensesByCategoryWithDiff(list, now);
    expect(slices.map((s) => s.id)).toEqual(['housing', 'food', 'leisure']);
    expect(slices[0].diffPct).toBe(0);
    expect(slices[1].diffPct).toBe(50);
    expect(slices[2].diffPct).toBeNull();
  });

  it('agrupa categorias excedentes em rest mantendo a soma da comparação', () => {
    const now = d('2026-12-20');
    const list = [
      entry('1', 'A', 'expense', 'housing', 50_000, '2026-12-01'),
      entry('2', 'B', 'expense', 'food', 40_000, '2026-12-02'),
      entry('3', 'C', 'expense', 'transport', 30_000, '2026-12-03'),
      entry('4', 'D', 'expense', 'leisure', 20_000, '2026-12-04'),
      entry('5', 'C ant', 'expense', 'transport', 15_000, '2026-11-03'),
      entry('6', 'D ant', 'expense', 'leisure', 5_000, '2026-11-04'),
    ].map((e) => e.data);

    const slices = expensesByCategoryWithDiff(list, now, 3);
    expect(slices.map((s) => s.id)).toEqual(['housing', 'food', 'rest']);
    expect(slices[2].cents).toBe(50_000);
    expect(slices[2].previousCents).toBe(20_000);
    expect(slices[2].diffPct).toBe(150);
  });

  it('retorna os maiores gastos do mês ordenados por valor', () => {
    const now = d('2026-12-18');
    const list = [
      entry('1', 'Café', 'expense', 'food', 1_200, '2026-12-10'),
      entry('2', 'Salário', 'income', 'salary', 900_000, '2026-12-05'),
      entry('3', 'Aluguel', 'expense', 'housing', 250_000, '2026-12-05'),
      entry('4', 'Notebook', 'expense', 'other', 450_000, '2026-12-08'),
      entry('5', 'Mês anterior', 'expense', 'housing', 999_999, '2026-11-05'),
    ];
    expect(topExpensesOfMonth(list, now, 2).map((e) => e.id)).toEqual(['4', '3']);
  });

  it('navega meses, agrupa lançamentos por dia e calcula taxa de poupança', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(formatMonthTitle('2026-12').toLowerCase()).toContain('dezembro');

    const list = [
      entry('1', 'A', 'expense', 'food', 1_000, '2026-12-18'),
      entry('2', 'B', 'income', 'salary', 5_000, '2026-12-18'),
      entry('3', 'C', 'expense', 'food', 2_000, '2026-12-17'),
    ];
    const groups = groupEntriesByDay(list);
    expect(groups).toHaveLength(2);
    expect(groups[0].dayNumber).toBe('18');
    expect(groups[0].entries).toHaveLength(2);
    expect(monthTotals(list)).toEqual({ incomeCents: 5_000, expenseCents: 3_000 });
    expect(savingsRate(5_000, 3_000)).toBe(40);
    expect(savingsRate(0, 3_000)).toBeNull();
  });

  it('filtra gastos por janela de 1, 3 e 6 meses ignorando receitas, futuro e meses antigos', () => {
    const now = d('2026-12-18');
    const list = [
      entry('1', 'Salário', 'income', 'salary', 900_000, '2026-12-05'),
      entry('2', 'Mercado', 'expense', 'food', 10_000, '2026-12-10'),
      entry('3', 'Mercado', 'expense', 'food', 20_000, '2026-10-15'),
      entry('4', 'Farmácia', 'expense', 'health', 30_000, '2026-07-01'),
      entry('5', 'Antigo', 'expense', 'otherExpense', 99_000, '2026-06-30'),
      entry('6', 'Futuro', 'expense', 'leisure', 88_000, '2027-01-05'),
      entry('7', 'Zerado', 'expense', 'food', 0, '2026-12-12'),
    ].map((e) => e.data);

    expect(topSpendingBreakdown(list, now, { months: 1, groupBy: 'category' }).totalCents).toBe(10_000);
    expect(topSpendingBreakdown(list, now, { months: 3, groupBy: 'category' }).totalCents).toBe(30_000);
    const six = topSpendingBreakdown(list, now, { months: 6, groupBy: 'category' });
    expect(six.totalCents).toBe(60_000);
    expect(six.totalCount).toBe(3);
  });

  it('agrupa por lugar unificando prefixos bancários e mantendo rótulo mais recente e categoria predominante', () => {
    const now = d('2026-12-18');
    const list = [
      entry('1', 'Compra no débito · IFOOD', 'expense', 'food', 4_000, '2026-10-05'),
      entry('2', 'Cartão Inter · iFood', 'expense', 'food', 6_000, '2026-12-10'),
      entry('3', 'Pix · iFood', 'expense', 'otherExpense', 5_000, '2026-11-20'),
      entry('4', 'UBER', 'expense', 'transport', 5_000, '2026-12-01'),
    ].map((e) => e.data);

    const res = topSpendingBreakdown(list, now, { months: 3, groupBy: 'merchant' });
    expect(res.totalCents).toBe(20_000);
    expect(res.totalCount).toBe(4);
    expect(res.items[0]).toMatchObject({
      id: 'IFOOD',
      label: 'iFood',
      cents: 15_000,
      count: 3,
      share: 0.75,
      category: 'food',
      isRest: false,
    });
    expect(res.items[1]).toMatchObject({
      id: 'UBER',
      label: 'UBER',
      cents: 5_000,
      count: 1,
      share: 0.25,
      category: 'transport',
      isRest: false,
    });
  });

  it('usa categoryTitle e agrupa excedentes em rest para lugar e categoria', () => {
    const now = d('2026-12-18');
    const list = [
      entry('1', 'A', 'expense', 'housing', 50_000, '2026-12-01'),
      entry('2', 'B', 'expense', 'food', 30_000, '2026-12-02'),
      entry('3', 'C', 'expense', 'transport', 15_000, '2026-12-03'),
      entry('4', 'D', 'expense', 'leisure', 5_000, '2026-12-04'),
    ].map((e) => e.data);

    const names: Record<string, string> = { housing: 'Moradia', food: 'Alimentação' };
    const byCat = topSpendingBreakdown(list, now, {
      months: 1,
      groupBy: 'category',
      top: 3,
      categoryTitle: (id) => names[id] ?? id,
    });
    expect(byCat.items.map((i) => i.id)).toEqual(['housing', 'food', 'rest']);
    expect(byCat.items[0].label).toBe('Moradia');
    expect(byCat.items[2]).toMatchObject({
      id: 'rest',
      label: 'Demais categorias',
      cents: 20_000,
      count: 2,
      share: 0.2,
      category: 'otherExpense',
      isRest: true,
    });

    const byMerchant = topSpendingBreakdown(list, now, { months: 1, groupBy: 'merchant', top: 3 });
    expect(byMerchant.items[2]).toMatchObject({
      id: 'rest',
      label: 'Outros lugares',
      cents: 20_000,
      count: 2,
      isRest: true,
    });
  });

  it('retorna estrutura vazia quando não há gastos no período', () => {
    const now = d('2026-12-18');
    expect(topSpendingBreakdown([], now, { months: 3, groupBy: 'merchant' })).toEqual({
      totalCents: 0,
      totalCount: 0,
      items: [],
    });
  });
});
