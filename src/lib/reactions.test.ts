import { describe, expect, it } from 'vitest';
import { petReaction, type ReactionEntry } from './reactions';

// Mesmos casos de MyAppTests/PetReactionTests.swift, no app.
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const now = day(2026, 11, 26);
let next = 0;
const entry = (
  date: number,
  kind: 'income' | 'expense',
  amountCents: number,
  title = 'Mercado',
  category = kind === 'income' ? 'otherIncome' : 'food',
): ReactionEntry => ({ id: `e${(next += 1)}`, date, kind, amountCents, title, category });

/** O formatador de moeda põe um espaço não separável depois de "R$". */
const text = (message: string | undefined) => message?.replace(/\u00a0/g, ' ');

/** Outubro com R$ 100 por dia: até o dia 26 são R$ 2.600. */
const october = Array.from({ length: 31 }, (_, i) => entry(day(2026, 10, i + 1), 'expense', 10_000));

describe('petReaction', () => {
  it('sem motivo, sem reação', () => {
    expect(petReaction([], now)).toBeNull();
    expect(petReaction([...october, entry(day(2026, 11, 10), 'expense', 250_000)], now)).toBeNull();
  });

  it('se assusta com gasto grande recente, o maior deles', () => {
    const r = petReaction(
      [entry(day(2026, 11, 25), 'expense', 150_000, 'TV nova'), entry(day(2026, 11, 24), 'expense', 300_000, 'Aluguel')],
      now,
    );
    expect(r?.kind).toBe('startled');
    expect(text(r?.message)).toBe('Eita! R$ 3.000,00 em Aluguel?!');
  });

  it('gasto grande antigo ou abaixo do limite não assusta; o limite sobe com o custo de vida', () => {
    expect(petReaction([entry(day(2026, 11, 20), 'expense', 500_000)], now)).toBeNull();
    expect(petReaction([entry(day(2026, 11, 25), 'expense', 99_999)], now)).toBeNull();
    // Custo de vida de R$ 15.000: assusta a partir de R$ 4.500.
    expect(petReaction([entry(day(2026, 11, 25), 'expense', 300_000)], now, 1_500_000)).toBeNull();
    expect(petReaction([entry(day(2026, 11, 25), 'expense', 450_000)], now, 1_500_000)?.kind).toBe('startled');
  });

  it('fica preocupado quando o mês está 20% acima do anterior no mesmo dia', () => {
    const r = petReaction([...october, entry(day(2026, 11, 10), 'expense', 340_000)], now);
    expect(r?.kind).toBe('worried');
    expect(text(r?.message)).toBe('Hmm… já gastamos R$ 800,00 a mais que em outubro até hoje.');
    expect(r?.key).toBe('worried:2026-11');
  });

  it('comemora salário e entradas grandes recentes', () => {
    const salary = petReaction([entry(day(2026, 11, 25), 'income', 560_000, 'Salário GLOBO', 'salary')], now);
    expect(text(salary?.message)).toBe('Oba! Caiu o salário: R$ 5.600,00!');
    const pix = petReaction([entry(day(2026, 11, 26), 'income', 120_000, 'Transferência recebida · FULANO')], now);
    expect(pix?.kind).toBe('celebrating');
    expect(text(pix?.message)).toBe('Oba! Entrou R$ 1.200,00 de FULANO!');
    expect(petReaction([entry(day(2026, 11, 26), 'income', 5_000, 'Rendimentos')], now)).toBeNull();
  });

  it('fica orgulhoso quando gasta 10% menos que no mês anterior', () => {
    const r = petReaction([...october, entry(day(2026, 11, 3), 'expense', 200_000)], now);
    expect(r?.kind).toBe('proud');
    expect(text(r?.message)).toBe('Que orgulho! Estamos gastando R$ 600,00 a menos que em outubro.');
  });

  it('o susto vem antes da festa', () => {
    const r = petReaction(
      [entry(day(2026, 11, 25), 'income', 560_000, 'Salário', 'salary'), entry(day(2026, 11, 26), 'expense', 200_000, 'Conserto')],
      now,
    );
    expect(r?.kind).toBe('startled');
  });
});
