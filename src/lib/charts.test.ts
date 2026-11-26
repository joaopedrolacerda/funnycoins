import { describe, expect, it } from 'vitest';
import { compactBrl, expensesByCategory, monthPace, monthlyFlow, niceMax, previousSameDay, type CashEntryLike } from './charts';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const now = day(2026, 11, 26);
const entry = (date: number, kind: 'income' | 'expense', amountCents: number, category = 'food'): CashEntryLike => ({
  date,
  kind,
  amountCents,
  category,
});

describe('monthlyFlow', () => {
  it('soma entradas e saídas dos últimos 6 meses, com meses vazios em zero', () => {
    const flow = monthlyFlow(
      [
        entry(day(2026, 11, 5), 'income', 850000, 'salary'),
        entry(day(2026, 11, 6), 'expense', 23550),
        entry(day(2026, 11, 20), 'expense', 1890),
        entry(day(2026, 9, 1), 'expense', 5590),
        entry(day(2026, 5, 31), 'expense', 99999), // fora da janela
      ],
      now,
    );
    expect(flow.map((m) => m.key)).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    expect(flow.map((m) => m.label)).toEqual(['jun', 'jul', 'ago', 'set', 'out', 'nov']);
    expect(flow[5]).toMatchObject({ incomeCents: 850000, expenseCents: 25440, longLabel: 'novembro de 2026' });
    expect(flow[3].expenseCents).toBe(5590);
    expect(flow[0]).toMatchObject({ incomeCents: 0, expenseCents: 0 });
  });

  it('atravessa a virada do ano', () => {
    expect(monthlyFlow([], day(2027, 2, 10), 4).map((m) => m.key)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('expensesByCategory', () => {
  it('só gastos do mês atual, do maior para o menor', () => {
    const slices = expensesByCategory(
      [
        entry(day(2026, 11, 2), 'expense', 100, 'transport'),
        entry(day(2026, 11, 3), 'expense', 500, 'food'),
        entry(day(2026, 11, 4), 'expense', 300, 'food'),
        entry(day(2026, 11, 4), 'income', 9000, 'salary'),
        entry(day(2026, 10, 30), 'expense', 7000, 'housing'),
      ],
      now,
    );
    expect(slices).toEqual([
      { id: 'food', cents: 800 },
      { id: 'transport', cents: 100 },
    ]);
  });

  it('junta as menores em "Outras" quando passa do limite', () => {
    const cats = ['food', 'transport', 'housing', 'health', 'leisure', 'bills', 'education'];
    const list = cats.map((category, i) => entry(day(2026, 11, 10), 'expense', (cats.length - i) * 100, category));
    const slices = expensesByCategory(list, now, 5);
    expect(slices.map((s) => s.id)).toEqual(['food', 'transport', 'housing', 'health', 'rest']);
    expect(slices[4].cents).toBe(300 + 200 + 100);
  });

  it('mês sem gastos fica vazio', () => {
    expect(expensesByCategory([], now)).toEqual([]);
  });
});

describe('eixo', () => {
  it('arredonda o topo para 1, 2 ou 5 vezes uma potência de 10', () => {
    expect(niceMax(0)).toBe(100);
    expect(niceMax(850000)).toBe(1000000);
    expect(niceMax(1_900_000)).toBe(2_000_000);
    expect(niceMax(2_100_000)).toBe(5_000_000);
    expect(niceMax(500)).toBe(500);
  });

  it('escreve valores curtos', () => {
    expect(compactBrl(0)).toBe('R$ 0');
    expect(compactBrl(50000)).toBe('R$ 500');
    expect(compactBrl(200000)).toBe('R$ 2 mil');
    expect(compactBrl(1_550_000)).toBe('R$ 15,5 mil');
    expect(compactBrl(150_000_000)).toBe('R$ 1,5 mi');
  });
});

describe('monthPace', () => {
  it('acumula os gastos dia a dia neste mês até hoje e no mês passado inteiro', () => {
    const pace = monthPace(
      [
        entry(day(2026, 11, 1), 'expense', 1000),
        entry(day(2026, 11, 3), 'expense', 500),
        entry(day(2026, 11, 3), 'income', 99999),
        entry(day(2026, 11, 28), 'expense', 777), // depois de hoje (26): não entra
        entry(day(2026, 10, 2), 'expense', 300),
        entry(day(2026, 10, 31), 'expense', 200),
      ],
      now,
    );
    expect(pace.today).toBe(26);
    expect(pace.daysInMonth).toBe(30);
    expect(pace.current).toHaveLength(26);
    expect(pace.current.slice(0, 4)).toEqual([1000, 1000, 1500, 1500]);
    expect(pace.current[25]).toBe(1500);
    expect(pace.previous).toHaveLength(31);
    expect(pace.previous[0]).toBe(0);
    expect(pace.previous[1]).toBe(300);
    expect(pace.previous[30]).toBe(500);
    expect(pace.previousName).toBe('outubro');
    expect(previousSameDay(pace)).toBe(300);
  });

  it('no dia 31, compara com o último dia de um mês passado mais curto', () => {
    const pace = monthPace([entry(day(2026, 11, 30), 'expense', 400)], day(2026, 12, 31));
    expect(pace.previous).toHaveLength(30);
    expect(previousSameDay(pace)).toBe(400);
  });
});
