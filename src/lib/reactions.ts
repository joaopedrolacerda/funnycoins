// Reações passageiras do bichinho ao que acontece com o dinheiro. Não são humores do jogo (esses vêm do WASM):
// são uma camada por cima, que aparece na casa do bichinho até a pessoa tocar nele.
// A mesma lógica existe no app, em PetReaction.swift: mudou aqui, mude lá (e nos testes dos dois).

import { brl } from './money';
import { monthPace, previousSameDay, type CashEntryLike } from './charts';

export type PetReactionKind = 'startled' | 'worried' | 'celebrating' | 'proud';

export interface PetReaction {
  kind: PetReactionKind;
  message: string;
  /** Muda quando o motivo muda: a reação dispensada não volta, mas um motivo novo aparece. */
  key: string;
}

export interface ReactionEntry extends CashEntryLike {
  id: string;
  title: string;
}

const DAY = 24 * 60 * 60 * 1000;
/** Quanto tempo depois do lançamento o bichinho ainda reage a ele. */
export const RECENT_DAYS = 3;
/** Gasto que assusta: R$ 1.000 ou 30% do custo de vida do mês, o que for maior. */
export const STARTLE_MIN_CENTS = 100_000;
export const STARTLE_SHARE = 0.3;
/** Entrada que dá festa (fora o salário, que sempre dá). */
export const CELEBRATE_MIN_CENTS = 100_000;

export const reactionTitle: Record<PetReactionKind, string> = {
  startled: 'Assustado',
  worried: 'Preocupado',
  celebrating: 'Comemorando',
  proud: 'Orgulhoso',
};

function shortTitle(title: string): string {
  const clean = title.split('·').pop()?.trim() ?? title;
  return clean.length > 28 ? `${clean.slice(0, 27)}…` : clean;
}

function monthKeyOf(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * A reação mais importante agora, ou `null`. Ordem: susto com gasto grande, preocupação com o ritmo do mês,
 * festa com entrada de dinheiro e orgulho por gastar menos que no mês passado.
 */
export function petReaction(entries: ReactionEntry[], now: number, monthlyEssentialCostCents = 0): PetReaction | null {
  const recent = entries.filter((e) => e.date <= now && now - e.date <= RECENT_DAYS * DAY);

  const startleAt = Math.max(STARTLE_MIN_CENTS, Math.round(monthlyEssentialCostCents * STARTLE_SHARE));
  const big = recent
    .filter((e) => e.kind === 'expense' && e.amountCents >= startleAt)
    .sort((a, b) => b.amountCents - a.amountCents)[0];
  if (big) {
    return {
      kind: 'startled',
      message: `Eita! ${brl(big.amountCents)} em ${shortTitle(big.title)}?!`,
      key: `startled:${big.id}`,
    };
  }

  const pace = monthPace(entries, now);
  const spent = pace.current.at(-1) ?? 0;
  const before = previousSameDay(pace);
  const month = monthKeyOf(now);
  if (pace.today >= 5 && before > 0 && spent > before * 1.2 && spent - before >= 20_000) {
    return {
      kind: 'worried',
      message: `Hmm… já gastamos ${brl(spent - before)} a mais que em ${pace.previousName} até hoje.`,
      key: `worried:${month}`,
    };
  }

  const income = recent
    .filter((e) => e.kind === 'income' && (e.category === 'salary' || e.amountCents >= CELEBRATE_MIN_CENTS))
    .sort((a, b) => b.amountCents - a.amountCents)[0];
  if (income) {
    return {
      kind: 'celebrating',
      message:
        income.category === 'salary'
          ? `Oba! Caiu o salário: ${brl(income.amountCents)}!`
          : `Oba! Entrou ${brl(income.amountCents)} de ${shortTitle(income.title)}!`,
      key: `celebrating:${income.id}`,
    };
  }

  if (pace.today >= 10 && before > 0 && spent < before * 0.9) {
    return {
      kind: 'proud',
      message: `Que orgulho! Estamos gastando ${brl(before - spent)} a menos que em ${pace.previousName}.`,
      key: `proud:${month}`,
    };
  }

  return null;
}
