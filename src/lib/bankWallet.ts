import type { BankAccount } from './api';

export interface BankGroup {
  itemId: string;
  institution: string;
  color: string;
  bankAccounts: BankAccount[];
  creditCards: BankAccount[];
  bankBalanceCents: number;
  creditBalanceCents: number;
}

const BANK_COLORS: [RegExp, string][] = [
  [/inter/i, '#d95300'],
  [/nu\b|nubank|nu pagamentos/i, '#7c12d1'],
  [/ita[uú]/i, '#c45e00'],
  [/caixa/i, '#005ca9'],
  [/mercado\s*pago/i, '#007eb5'],
  [/santander/i, '#cc0000'],
  [/bradesco/i, '#cc092f'],
  [/banco do brasil|\bbb\b/i, '#b8860b'],
  [/c6/i, '#2b2b30'],
];

const FALLBACK_COLORS = ['#2a78d6', '#5e4ae3', '#0f766e', '#b45309'];

export function bankColor(institution: string, index = 0): string {
  for (const [pattern, color] of BANK_COLORS) {
    if (pattern.test(institution)) return color;
  }
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length];
}

/** Fatura aberta do cartão. Sem ela, usa o saldo informado pelo banco (veja `cardBillLabel`). */
export function cardBillCents(card: BankAccount): number {
  return card.openBillCents ?? card.balanceCents;
}

export function cardBillLabel(card: BankAccount): string {
  return card.openBillCents == null ? 'Limite usado' : 'Fatura atual';
}

/** Agrupa contas e cartões por banco conectado, calculando totais separados. */
export function groupAccountsByBank(accounts: BankAccount[]): BankGroup[] {
  const map = new Map<string, BankGroup>();
  for (const account of accounts) {
    let group = map.get(account.itemId);
    if (!group) {
      group = {
        itemId: account.itemId,
        institution: account.institution,
        color: bankColor(account.institution, map.size),
        bankAccounts: [],
        creditCards: [],
        bankBalanceCents: 0,
        creditBalanceCents: 0,
      };
      map.set(account.itemId, group);
    }
    if (account.kind === 'CREDIT') {
      group.creditCards.push(account);
      group.creditBalanceCents += cardBillCents(account);
    } else {
      group.bankAccounts.push(account);
      group.bankBalanceCents += account.balanceCents;
    }
  }
  return [...map.values()];
}

/** Parte do limite em uso, de 0 a 1. O saldo do cartão pode vir zerado (Inter): prefere o disponível. */
export function limitUsage(card: BankAccount): number {
  const limit = card.creditLimitCents ?? 0;
  if (limit <= 0) return 0;
  const used = card.availableCreditLimitCents == null ? card.balanceCents : limit - card.availableCreditLimitCents;
  return Math.min(1, Math.max(0, used / limit));
}

export interface WalletTotals {
  bankCents: number;
  invoicesCents: number;
  bankCount: number;
  cardCount: number;
}

export function walletTotals(accounts: BankAccount[]): WalletTotals {
  const cards = accounts.filter((account) => account.kind === 'CREDIT');
  const banks = accounts.filter((account) => account.kind !== 'CREDIT');
  return {
    bankCents: banks.reduce((sum, account) => sum + account.balanceCents, 0),
    invoicesCents: cards.reduce((sum, card) => sum + cardBillCents(card), 0),
    bankCount: banks.length,
    cardCount: cards.length,
  };
}
