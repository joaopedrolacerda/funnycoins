import { describe, expect, it } from 'vitest';
import { billKey, billName, newPaidMonths, suggestBills } from './billSuggestions';
import { addSuggestedBill, syncBillPayments } from './actions';
import type { CashEntryData } from './records';
import { testStore } from './test-support';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const now = day(2026, 11, 26);
const expense = (date: number, title: string, amountCents: number, category = 'bills'): CashEntryData => ({
  title,
  amountCents,
  date,
  kind: 'expense',
  category,
});
/** Um pagamento por mês, de junho a novembro (títulos como vieram dos bancos reais). */
const monthly = (title: string, amounts: number[], dayOfMonth = 9, category = 'bills', firstMonth = 6) =>
  amounts.map((cents, i) => expense(day(2026, firstMonth + i, dayOfMonth), title, cents, category));

describe('billKey e billName', () => {
  it('a chave é quem recebeu, só com as letras; o nome é a parte depois do "·"', () => {
    // Como veio do banco real: o mesmo pagamento com títulos diferentes.
    expect(billKey('Pagamento efetuado · GIGA MAIS FIBRA TELECOMUNICACOES S.A')).toBe(
      billKey('Transferência enviada pelo Pix · GIGA MAIS FIBRA TELECOMUNICACOES S A'),
    );
    expect(billKey('IFD*IFOOD CLUB')).toBe('IFDIFOODCLUB');
    expect(billKey('Manual Saude Brasil 2/3')).toBe('MANUALSAUDEBRASIL');
    expect(billName('Transferência enviada pelo Pix · CLARO S A')).toBe('CLARO S A');
    expect(billName('WELLHUB JOAO PEDRO LAC')).toBe('WELLHUB JOAO PEDRO LAC');
  });
});

describe('suggestBills', () => {
  it('sugere pagamento mensal com valor estável, com mediana, dia mais tardio e meses pagos', () => {
    const entries = [
      ...monthly('Pagamento efetuado · GIGA MAIS FIBRA', [14000, 14158, 14200, 14158, 14600, 14158]),
      // Luz varia mais, mas é categoria de conta.
      ...monthly('Transferência enviada pelo Pix · COMPANHIA PAULISTA DE FORCA E LUZ', [18000, 22000, 20000, 16000], 7, 'housing', 8),
    ];
    const list = suggestBills(entries, [], now);
    expect(list.map((s) => s.name)).toEqual(['COMPANHIA PAULISTA DE FORCA E LUZ', 'GIGA MAIS FIBRA']);
    const giga = list[1];
    expect(giga.amountCents).toBe(14158);
    expect(giga.dueDay).toBe(12); // costuma cair no dia 9, com 3 dias de folga
    expect(giga.paidMonths).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
    expect(list[0].paidMonths).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
    expect(list[0].amountCents).toBe(19000);
  });

  it('não sugere compra do dia a dia, valor que varia muito, coisa antiga ou com poucos meses', () => {
    const mercado = [6, 7, 8, 9, 10, 11].flatMap((m) => [5, 12, 19].map((d) => expense(day(2026, m, d), 'LUIZ TONIN FRANCA 09', 11500, 'food')));
    const pix = monthly('Transferência enviada pelo Pix · FULANO', [10000, 80000, 30000, 150000], 15, 'otherExpense');
    const cancelada = monthly('NETFLIX.COM', [5590, 5590, 5590], 1, 'leisure'); // junho a agosto: sumiu
    const ifood = monthly('IFD*PIZZARIA PAGANUCCI', [9656, 9656, 9656, 9656], 20, 'food', 8);
    const cinema = monthly('MOVIECOM FRANCA', [3600, 3900, 4200, 3900], 19, 'leisure', 8);
    const generico = monthly('Transferência enviada pelo Pix', [2390, 2390, 2390, 2390], 13, 'otherExpense', 8);
    const pouca = monthly('ACADEMIA', [9000, 9000], 10, 'health').map((e) => ({ ...e, date: e.date + 120 * 86_400_000 }));
    expect(suggestBills([...mercado, ...pix, ...cancelada, ...pouca, ...ifood, ...cinema, ...generico], [], now)).toEqual([]);
  });

  it('junta o mesmo pagamento com títulos diferentes e aceita um mês faltando', () => {
    const entries = [
      ...monthly('Pagamento efetuado · GIGA MAIS FIBRA TELECOMUNICACOES S.A', [13999, 13999, 13999, 15031, 14718]),
      expense(day(2026, 11, 7), 'Transferência enviada pelo Pix · GIGA MAIS FIBRA TELECOMUNICACOES S A', 14718),
      // Claro: o pagamento de novembro ainda não chegou (último em 9/10, há 48 dias).
      ...monthly('Transferência enviada pelo Pix · CLARO S A', [8890, 8890, 8890, 8890, 8890]),
    ];
    const list = suggestBills(entries, [], now);
    expect(list.map((s) => s.name)).toEqual(['GIGA MAIS FIBRA TELECOMUNICACOES S A', 'CLARO S A']);
    expect(list[0].paidMonths).toHaveLength(6);
  });

  it('fora da categoria de conta, só sugere valor bem estável (assinatura, parcela)', () => {
    const fixo = monthly('Transferência enviada pelo Pix · MARCELO', [38600, 38600, 38600, 38600], 10, 'otherExpense');
    expect(suggestBills(fixo.map((e) => ({ ...e, date: e.date + 60 * 86_400_000 })), [], now)[0]?.name).toBe('MARCELO');
  });

  it('não sugere o que já virou conta nem o que foi ignorado', () => {
    const entries = monthly('Pagamento efetuado · GIGA MAIS FIBRA', [14158, 14158, 14158, 14158, 14158, 14158]);
    const key = billKey('Pagamento efetuado · GIGA MAIS FIBRA');
    const bill = { name: 'Internet', amountCents: 14158, dueDay: 9, paidMonths: [], createdAt: 0, match: key };
    expect(suggestBills(entries, [bill], now)).toEqual([]);
    expect(suggestBills(entries, [], now, [key])).toEqual([]);
    // Conta cadastrada à mão com o mesmo nome também conta.
    expect(suggestBills(entries, [{ ...bill, name: 'Pagamento efetuado · GIGA MAIS FIBRA', match: undefined }], now)).toEqual([]);
  });
});

describe('contas ligadas ao banco', () => {
  it('a conta adicionada nasce paga nos meses do histórico e se marca nos meses novos', () => {
    const { store } = testStore(now);
    const entries = monthly('Pagamento efetuado · GIGA MAIS FIBRA', [14158, 14158, 14158, 14158, 14158]); // até outubro
    for (const e of entries) store.insert('cashEntry', { ...e, source: 'pluggy' } as CashEntryData);
    const [suggestion] = suggestBills(entries, [], day(2026, 10, 20));
    addSuggestedBill(store, suggestion, now);
    const bill = store.active('bill')[0];
    expect(bill.data.paidMonths).toEqual(['2026-06', '2026-07', '2026-08', '2026-09', '2026-10']);

    expect(syncBillPayments(store)).toBe(0);
    store.insert('cashEntry', expense(day(2026, 11, 9), 'PAGAMENTO EFETUADO · Giga Mais Fibra', 14300));
    expect(newPaidMonths(store.active('bill')[0].data, store.active('cashEntry').map((r) => r.data))).toEqual(['2026-11']);
    expect(syncBillPayments(store)).toBe(1);
    expect(store.active('bill')[0].data.paidMonths.at(-1)).toBe('2026-11');
    // Não cria lançamento: o pagamento já veio do banco.
    expect(store.active('cashEntry')).toHaveLength(6);
  });

  it('conta sem match (cadastrada à mão) não é mexida', () => {
    const { store } = testStore(now);
    store.insert('bill', { name: 'Aluguel', amountCents: 100000, dueDay: 5, paidMonths: [], createdAt: 0 });
    store.insert('cashEntry', expense(day(2026, 11, 5), 'Aluguel', 100000));
    expect(syncBillPayments(store)).toBe(0);
  });
});
