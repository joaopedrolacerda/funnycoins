// Conexão com bancos (Open Finance pela Pluggy). O segredo da Pluggy fica só no backend:
// aqui pedimos um connect token, abrimos o widget e avisamos o backend do banco conectado.
// As transações importadas chegam como lançamentos comuns pela sincronização.

export interface BankItem {
  itemId: string;
  connectorName: string;
  /** Banco de verdade, tirado das contas (no MeuPluggy o conector não diz o banco). */
  institution?: string | null;
  status: string;
  /** Milissegundos. `null` antes da primeira importação. */
  lastSyncedAt: number | null;
}

export interface ImportSummary {
  created: number;
  updated: number;
  /** Já importados que uma regra nova passou a deixar de fora (ex.: pagamento de fatura). */
  removed?: number;
}

export interface BankApi {
  connectToken(itemId?: string): Promise<{ accessToken: string }>;
  registerItem(itemId: string): Promise<{ item: BankItem; imported: ImportSummary }>;
}

/** Abre o widget e resolve com o id do item conectado, ou `null` se a pessoa fechar sem conectar. */
export type OpenWidget = (options: { connectToken: string; updateItem?: string }) => Promise<string | null>;

/**
 * Fluxo completo: token → widget → registro no backend → sincronização.
 * Devolve `null` quando a pessoa desiste no meio.
 */
export async function connectBank(
  api: BankApi,
  openWidget: OpenWidget,
  sync: () => Promise<void>,
  updateItem?: string,
): Promise<{ item: BankItem; imported: ImportSummary } | null> {
  const { accessToken } = await api.connectToken(updateItem);
  const itemId = await openWidget({ connectToken: accessToken, updateItem });
  if (!itemId) return null;
  const result = await api.registerItem(itemId);
  await sync();
  return result;
}

/** Nome para mostrar: o banco, e o conector só quando é diferente (ex.: "Mercado Pago" via "MeuPluggy"). */
export function bankTitle(bank: BankItem): { name: string; via: string | null } {
  const name = bank.institution?.trim() || bank.connectorName;
  return { name, via: name === bank.connectorName ? null : bank.connectorName };
}

const statusLabels: Record<string, string> = {
  UPDATED: 'Atualizado',
  UPDATING: 'Atualizando...',
  LOGIN_ERROR: 'Precisa entrar de novo',
  WAITING_USER_INPUT: 'Precisa entrar de novo',
  WAITING_USER_ACTION: 'Precisa entrar de novo',
  OUTDATED: 'Desatualizado',
};

export function bankStatusLabel(status: string): string {
  return statusLabels[status] ?? 'Desatualizado';
}

/** Situações em que a pessoa precisa reconectar pelo widget. */
export function needsReconnect(status: string): boolean {
  return ['LOGIN_ERROR', 'WAITING_USER_INPUT', 'WAITING_USER_ACTION', 'OUTDATED'].includes(status);
}

export function importMessage({ created, updated, removed = 0 }: ImportSummary): string {
  if (created === 0 && updated === 0 && removed === 0) return 'Nenhuma transação nova.';
  const parts: string[] = [];
  if (created > 0) parts.push(created === 1 ? '1 lançamento novo' : `${created} lançamentos novos`);
  if (updated > 0) parts.push(updated === 1 ? '1 atualizado' : `${updated} atualizados`);
  if (removed > 0) parts.push(removed === 1 ? '1 removido' : `${removed} removidos`);
  const last = parts.pop();
  return `${parts.length ? `${parts.join(', ')} e ` : ''}${last}.`;
}

/** Widget real da Pluggy, carregado só quando a pessoa clica (o SDK não entra no pacote principal). */
export const openPluggyWidget: OpenWidget = async ({ connectToken, updateItem }) => {
  const { PluggyConnect } = await import('pluggy-connect-sdk');
  const includeSandbox = import.meta.env.DEV || import.meta.env.VITE_PLUGGY_SANDBOX === 'true';
  return new Promise<string | null>((resolve, reject) => {
    let done = false;
    const finish = (value: string | null, error?: Error) => {
      if (done) return;
      done = true;
      void widget.destroy().catch(() => undefined);
      if (error) reject(error);
      else resolve(value);
    };
    const widget = new PluggyConnect({
      connectToken,
      updateItem,
      includeSandbox,
      language: 'pt',
      onSuccess: ({ item }) => finish(item.id),
      onError: (error) => finish(null, new Error(error.message || 'Não deu para conectar o banco')),
      onClose: () => finish(null),
    });
    widget.init().catch((error: unknown) => finish(null, error instanceof Error ? error : new Error(String(error))));
  });
};
