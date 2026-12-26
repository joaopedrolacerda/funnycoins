// Cliente HTTP da API (shared/API.md).

import type { SyncRequest, SyncResponse } from './sync';
import type { BankApi, BankItem, ImportSummary } from './bank';

export interface BankAccount {
  id: string;
  itemId: string;
  institution: string;
  name: string;
  kind: 'BANK' | 'CREDIT' | string;
  number: string | null;
  /** No cartão é o limite usado, com as parcelas futuras. Para a fatura, use `cardBillCents`. */
  balanceCents: number;
  /** Só no cartão: total da fatura aberta. Nulo quando o banco não manda faturas. */
  openBillCents?: number | null;
  creditLimitCents: number | null;
  availableCreditLimitCents: number | null;
}

export interface UnavailableBank {
  itemId: string;
  institution: string;
}

export interface AccountsResponse {
  accounts: BankAccount[];
  unavailable?: UnavailableBank[];
}

export interface BillCategoryTotal {
  category: string;
  amountCents: number;
}

export interface CardBillEntry {
  month: string;
  dueDate: string | null;
  amountCents: number;
  status: 'paid' | 'closed' | 'open' | 'projected' | string;
  categories?: BillCategoryTotal[];
}

export interface CardBills {
  accountId: string;
  itemId: string;
  institution: string;
  name: string;
  number: string | null;
  bills: CardBillEntry[];
  /** O banco falhou ao mandar as faturas: os totais estão sem este cartão. */
  incomplete?: boolean;
}

export interface BankBillsResponse {
  cards: CardBills[];
  unavailable?: UnavailableBank[];
}

/** Em desenvolvimento fica vazio e o Vite repassa para o backend. */
const base = import.meta.env.VITE_API_URL ?? '';

export interface Session {
  token: string;
  userId: string;
  /** Código da conta, guardado neste navegador para a pessoa poder ver de novo. */
  code?: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Sem conexão com o servidor', 0);
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new ApiError(detail?.error ?? `Erro ${response.status}`, response.status);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const api = {
  /** Cria uma conta nova. O código vem só nesta resposta: o servidor guarda apenas o hash. */
  createCodeAccount: () => request<Session & { code: string }>('POST', '/v1/auth/code/new'),
  loginCode: (code: string) => request<Session>('POST', '/v1/auth/code', { code }),
  loginDev: (name: string) => request<Session>('POST', '/v1/auth/dev', { name }),
  loginGoogle: (identityToken: string) => request<Session>('POST', '/v1/auth/google', { identityToken }),
  logout: (token: string) => request<void>('POST', '/v1/auth/logout', undefined, token),
  deleteAccount: (token: string) => request<void>('DELETE', '/v1/account', undefined, token),
  sync: (token: string, body: SyncRequest) => request<SyncResponse>('POST', '/v1/sync', body, token),

  // Open Finance (Pluggy). Sem a Pluggy configurada no backend, respondem 404.
  bankItems: (token: string) => request<{ items: BankItem[] }>('GET', '/v1/bank/items', undefined, token),
  bankAccounts: (token: string) => request<AccountsResponse>('GET', '/v1/bank/accounts', undefined, token),
  bankBills: (token: string) => request<BankBillsResponse>('GET', '/v1/bank/bills', undefined, token),
  refreshBankItem: (token: string, itemId: string) =>
    request<{ item: BankItem; imported: ImportSummary }>('POST', `/v1/bank/items/${encodeURIComponent(itemId)}/refresh`, undefined, token),
  deleteBankItem: (token: string, itemId: string) =>
    request<void>('DELETE', `/v1/bank/items/${encodeURIComponent(itemId)}`, undefined, token),
};

/** Funções do fluxo de conexão de banco já com a sessão. */
export function bankApi(token: string): BankApi {
  return {
    connectToken: (itemId) => request('POST', '/v1/bank/connect-token', itemId ? { itemId } : {}, token),
    registerItem: (itemId) => request('POST', '/v1/bank/items', { itemId }, token),
  };
}
