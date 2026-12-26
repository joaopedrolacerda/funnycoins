import { describe, expect, it } from 'vitest';
import { firstMonth, purchasesOf, reviewMonth } from './monthReview';
import type { SyncRecord } from './records';

const d = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
let id = 0;
function entry(iso: string, title: string, category: string, reais: number, kind: 'income' | 'expense' = 'expense') {
  const data = { title, kind, category, amountCents: reais * 100, date: d(iso) };
  return { id: String(++id), kind: 'cashEntry', updatedAt: 1, data } as SyncRecord<'cashEntry'>;
}
const now = d('2026-12-25');

describe('reviewMonth', () => {
  it('no mês atual compara até o mesmo dia e ignora datas futuras', () => {
    const review = reviewMonth(
      [
        entry('2026-12-05', 'Salário', 'salary', 5000, 'income'),
        entry('2026-12-10', 'Mercado', 'food', 700),
        entry('2026-12-30', 'Parcela futura', 'leisure', 900),
        entry('2026-11-10', 'Mercado', 'food', 1000),
        entry('2026-11-28', 'Depois do dia 25', 'food', 400),
      ],
      '2026-12',
      now,
    );
    expect(review).toMatchObject({ isCurrent: true, day: 25, previousMonth: '2026-11', hasPrevious: true });
    expect(review.netCents).toBe(430_000);
    expect(review.expenseDiffCents).toBe(-30_000);
  });

  it('mês passado usa o mês inteiro e atravessa a virada do ano', () => {
    const review = reviewMonth(
      [entry('2026-01-31', 'A', 'food', 300), entry('2025-12-31', 'B', 'food', 100)],
      '2026-01',
      now,
    );
    expect(review).toMatchObject({ isCurrent: false, previousMonth: '2025-12', expenseDiffCents: 20_000 });
    expect(review.netCents).toBe(-30_000);
  });

  it('explica as maiores variações com o lugar responsável e esconde as pequenas', () => {
    const review = reviewMonth(
      [
        entry('2026-12-02', 'iFood', 'food', 500),
        entry('2026-12-03', 'Padaria', 'food', 100),
        entry('2026-11-02', 'iFood', 'food', 100),
        entry('2026-11-03', 'Padaria', 'food', 80),
        entry('2026-11-04', 'Uber', 'transport', 180),
        // R$ 40 a mais: menos de R$ 50.
        entry('2026-12-04', 'Cinema', 'leisure', 100),
        entry('2026-11-05', 'Cinema', 'leisure', 60),
        // R$ 60 a mais, mas só 3%.
        entry('2026-12-06', 'Aluguel', 'housing', 2060),
        entry('2026-11-06', 'Aluguel', 'housing', 2000),
      ],
      '2026-12',
      now,
    );
    expect(review.changes).toEqual([
      { kind: 'category', id: 'food', diffCents: 42_000, place: 'iFood' },
      { kind: 'category', id: 'transport', diffCents: -18_000, place: 'Uber' },
    ]);
  });

  it('sem mês anterior não compara nada', () => {
    const review = reviewMonth([entry('2026-12-02', 'iFood', 'food', 500)], '2026-12', now);
    expect(review.hasPrevious).toBe(false);
    expect(review.changes).toEqual([]);
  });

  it('mostra no máximo 4 mudanças e guarda uma vaga para a conta nova', () => {
    const cats = ['food', 'transport', 'leisure', 'housing', 'health'];
    const list = cats.map((c, i) => entry('2026-12-02', `Loja ${c}`, c, 1000 - i * 100));
    const old = entry('2026-08-02', 'Antigo', 'food', 10);
    const spotify = ['2026-10-08', '2026-11-08', '2026-12-08'].map((iso) => entry(iso, 'Spotify', 'bills', 21));
    const kinds = (records: SyncRecord<'cashEntry'>[], skip = {}) =>
      reviewMonth(records, '2026-12', now, skip).changes.map((c) => c.id);

    expect(kinds([...list, old, ...spotify])).toEqual(['food', 'transport', 'leisure', 'SPOTIFY']);
    // Já ignorada, ou sem histórico anterior para saber se é nova: a vaga volta para as categorias.
    expect(kinds([...list, old, ...spotify], { ignored: ['SPOTIFY'] })).toEqual(['food', 'transport', 'leisure', 'housing']);
    expect(kinds([...list, ...spotify])).toEqual(['food', 'transport', 'leisure', 'housing']);
    // Compra parcelada se repete, mas não é conta.
    const parcelas = ['10', '11', '12'].map((m, i) => entry(`2026-${m}-08`, `Notebook ${i + 1}/3`, 'bills', 21));
    expect(kinds([...list, old, ...parcelas])).not.toContain('NOTEBOOK');
    // Já existia antes: não é nova.
    expect(kinds([...list, old, ...spotify, entry('2026-09-08', 'Spotify', 'bills', 21)])).not.toContain('SPOTIFY');
  });
});

describe('purchasesOf', () => {
  it('abre as compras da categoria, do lugar ou do que ficou em "demais", da maior para a menor', () => {
    const list = [
      entry('2026-12-02', 'iFood', 'food', 50),
      entry('2026-12-03', 'Compra no débito · IFOOD', 'food', 90),
      entry('2026-12-04', 'Uber', 'transport', 20),
      entry('2026-12-05', 'Salário', 'salary', 5000, 'income'),
    ];
    const cents = (records: SyncRecord<'cashEntry'>[]) => records.map((r) => r.data.amountCents);
    expect(cents(purchasesOf(list, 'category', 'food'))).toEqual([9000, 5000]);
    expect(cents(purchasesOf(list, 'merchant', 'IFOOD'))).toEqual([9000, 5000]);
    expect(cents(purchasesOf(list, 'category', 'rest', ['food', 'rest']))).toEqual([2000]);
  });

  it('o seletor começa no primeiro mês com lançamento', () => {
    expect(firstMonth([entry('2026-03-02', 'A', 'food', 1), entry('2026-12-02', 'B', 'food', 1)], now)).toBe('2026-03');
    expect(firstMonth([], now)).toBe('2026-12');
  });
});
