// Contas fixas descobertas nos lançamentos: pagamentos que se repetem todo mês com valor parecido.
// Os bancos mandam lançamentos, não contas. Aqui viram sugestões; a pessoa escolhe quais adicionar.

import { monthKey } from './dates';
import type { BillData, CashEntryData } from './records';

const DAY = 24 * 60 * 60 * 1000;

/** Categorias de conta: nelas o valor pode variar mais (luz, plano de saúde). */
const BILL_CATEGORIES = new Set(['bills', 'housing', 'health', 'education']);
/** Mercado, restaurante e transporte nunca são conta fixa, mesmo repetindo todo mês. */
const NEVER = new Set(['food', 'transport']);
/** Variação aceita do valor (desvio padrão sobre a média). Lazer só como assinatura (valor quase igual). */
const BILL_SPREAD = 0.25;
const OTHER_SPREAD = 0.12;
const LEISURE_SPREAD = 0.03;
/** Títulos que não dizem quem recebeu: não dá para saber se é sempre a mesma conta. */
const GENERIC = new Set(['TRANSFERENCIAENVIADAPELOPIX', 'PIXENVIADO', 'PAGAMENTOEFETUADO', 'COMPRANODEBITO', 'TRANSACAODOBANCO']);
/** Meses diferentes em que precisa aparecer, dentro da janela. */
const MIN_MONTHS = 3;
const WINDOW_MONTHS = 6;
/** Mais vezes por mês que isso é compra do dia a dia (mercado, Uber), não conta. */
const MAX_PER_MONTH = 1.5;
/** Precisa ter aparecido recentemente (aceita um mês faltando): conta cancelada ou quitada não é sugerida. */
const RECENT_DAYS = 62;
/** Folga no vencimento, depois do dia em que costuma cair, para não marcar atrasada a conta que só não chegou. */
const DUE_SLACK_DAYS = 3;

export interface BillSuggestion {
  /** Identifica o pagamento: título sem números nem pontuação. Vai para `match` na conta. */
  key: string;
  name: string;
  amountCents: number;
  dueDay: number;
  /** Meses em que já foi pago, para a conta já nascer com o histórico. */
  paidMonths: string[];
}

/** Conta criada a partir de uma sugestão: guarda `match` para se marcar como paga sozinha. */
export type MatchedBill = BillData & { match?: string };

/**
 * Quem recebeu, só com as letras. O mesmo pagamento muda de título entre meses e bancos
 * ("Pagamento efetuado · GIGA MAIS FIBRA S.A" e "Transferência enviada pelo Pix · GIGA MAIS FIBRA S A"):
 * a chave fica igual.
 */
export function billKey(title: string): string {
  return (title.split('·').pop() ?? title)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]+/g, '');
}

/** Nome para a conta: a parte depois do "·" ("Transferência enviada pelo Pix · CLARO S A" vira "CLARO S A"). */
export function billName(title: string): string {
  const name = (title.split('·').pop() ?? title).trim();
  return name.length > 40 ? `${name.slice(0, 39)}…` : name || title.trim();
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Sugestões de contas fixas, da maior para a menor. Ignora as que já têm conta e as chaves em `ignored`. */
export function suggestBills(
  entries: CashEntryData[],
  bills: MatchedBill[],
  now: number,
  ignored: string[] = [],
): BillSuggestion[] {
  const today = new Date(now);
  const windowStart = new Date(today.getFullYear(), today.getMonth() - WINDOW_MONTHS, 1).getTime();
  const taken = new Set([...bills.flatMap((bill) => [bill.match ?? '', billKey(bill.name)]), ...ignored]);

  const groups = new Map<string, CashEntryData[]>();
  for (const entry of entries) {
    if (entry.kind !== 'expense' || entry.date < windowStart || entry.date > now) continue;
    const key = billKey(entry.title);
    if (!key || GENERIC.has(key) || taken.has(key) || NEVER.has(entry.category)) continue;
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  const suggestions: BillSuggestion[] = [];
  for (const [key, list] of groups) {
    const months = [...new Set(list.map((e) => monthKey(e.date)))].sort();
    if (months.length < MIN_MONTHS || list.length / months.length > MAX_PER_MONTH) continue;
    const last = Math.max(...list.map((e) => e.date));
    if (now - last > RECENT_DAYS * DAY) continue;

    const amounts = list.map((e) => e.amountCents);
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const spread = Math.sqrt(amounts.reduce((sum, a) => sum + (a - mean) ** 2, 0) / amounts.length) / mean;
    const category = list.at(-1)?.category ?? '';
    const limit = BILL_CATEGORIES.has(category) ? BILL_SPREAD : category === 'leisure' ? LEISURE_SPREAD : OTHER_SPREAD;
    if (spread > limit) continue;

    const latest = list.reduce((a, b) => (b.date > a.date ? b : a));
    suggestions.push({
      key,
      name: billName(latest.title),
      amountCents: median(amounts),
      dueDay: Math.min(28, median(list.map((e) => new Date(e.date).getDate())) + DUE_SLACK_DAYS),
      paidMonths: months,
    });
  }
  return suggestions.sort((a, b) => b.amountCents - a.amountCents);
}

/** Meses novos em que a conta aparece paga nos lançamentos (para contas com `match`). */
export function newPaidMonths(bill: MatchedBill, entries: CashEntryData[]): string[] {
  if (!bill.match) return [];
  const paid = new Set(bill.paidMonths);
  const months = entries
    .filter((e) => e.kind === 'expense' && billKey(e.title) === bill.match)
    .map((e) => monthKey(e.date))
    .filter((month) => !paid.has(month));
  return [...new Set(months)].sort();
}

const IGNORED_KEY = 'myapp.billIgnored';

/** Sugestões que a pessoa mandou ignorar neste navegador. */
export function readIgnoredBills(): string[] {
  try {
    return JSON.parse(localStorage.getItem(IGNORED_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function saveIgnoredBills(keys: string[]): void {
  try {
    localStorage.setItem(IGNORED_KEY, JSON.stringify(keys));
  } catch {
    // Sem armazenamento: a sugestão volta ao recarregar.
  }
}
