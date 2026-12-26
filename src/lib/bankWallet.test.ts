import { describe, expect, it } from 'vitest';
import type { BankAccount } from './api';
import { bankColor, cardBillCents, cardBillLabel, groupAccountsByBank, limitUsage, walletTotals } from './bankWallet';

function acct(partial: Partial<BankAccount> & Pick<BankAccount, 'id' | 'itemId' | 'institution' | 'kind' | 'balanceCents'>): BankAccount {
  return {
    name: 'Conta',
    number: null,
    creditLimitCents: null,
    availableCreditLimitCents: null,
    ...partial,
  };
}

describe('bankWallet', () => {
  it('atribui cores características por instituição', () => {
    expect(bankColor('BANCO INTER')).toBe('#d95300');
    expect(bankColor('Nu Pagamentos S.A.')).toBe('#7c12d1');
    expect(bankColor('Itau')).toBe('#c45e00');
    expect(bankColor('CAIXA')).toBe('#005ca9');
    expect(bankColor('Mercado Pago')).toBe('#007eb5');
  });

  it('agrupa contas e cartões por banco com totais separados', () => {
    const groups = groupAccountsByBank([
      acct({ id: '1', itemId: 'i1', institution: 'BANCO INTER', kind: 'BANK', balanceCents: 27322 }),
      acct({ id: '2', itemId: 'i1', institution: 'BANCO INTER', kind: 'CREDIT', balanceCents: 2388465 }),
      acct({ id: '3', itemId: 'i2', institution: 'Nu Pagamentos S.A.', kind: 'CREDIT', balanceCents: 50000 }),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0].bankAccounts).toHaveLength(1);
    expect(groups[0].creditCards).toHaveLength(1);
    expect(groups[0].bankBalanceCents).toBe(27322);
    expect(groups[0].creditBalanceCents).toBe(2388465);
    expect(groups[1].bankBalanceCents).toBe(0);
    expect(groups[1].creditBalanceCents).toBe(50000);
  });

  it('usa a fatura aberta do cartão, e não o limite usado com as parcelas futuras', () => {
    const card = acct({ id: '1', itemId: 'i1', institution: 'Itau', kind: 'CREDIT', balanceCents: 500_000, openBillCents: 80_000 });
    const paid = { ...card, id: '2', openBillCents: 0 };
    const unknown = { ...card, id: '3', openBillCents: null };
    expect([card, paid, unknown].map(cardBillCents)).toEqual([80_000, 0, 500_000]);
    expect([card, paid, unknown].map(cardBillLabel)).toEqual(['Fatura atual', 'Fatura atual', 'Limite usado']);
    expect(groupAccountsByBank([card, paid])[0].creditBalanceCents).toBe(80_000);
  });

  it('soma contas e faturas para o resumo', () => {
    const bank = acct({ id: '1', itemId: 'i1', institution: 'Itau', kind: 'BANK', balanceCents: 10_000 });
    const card = acct({ id: '2', itemId: 'i1', institution: 'Itau', kind: 'CREDIT', balanceCents: 500_000, openBillCents: 80_000 });
    expect(walletTotals([bank, card])).toEqual({ bankCents: 10_000, invoicesCents: 80_000, bankCount: 1, cardCount: 1 });
  });

  it('mede o uso do limite pelo disponível, mesmo quando o saldo vem zerado', () => {
    const card = acct({ id: '1', itemId: 'i1', institution: 'BANCO INTER', kind: 'CREDIT', balanceCents: 0 });
    const limits = { creditLimitCents: 3_173_000, availableCreditLimitCents: 777_824 };
    expect(limitUsage({ ...card, ...limits })).toBeCloseTo(0.755, 3);
    expect(limitUsage({ ...card, balanceCents: 50_000, creditLimitCents: 100_000 })).toBe(0.5);
    expect(limitUsage(card)).toBe(0);
  });
});
