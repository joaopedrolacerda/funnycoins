import { describe, expect, it } from 'vitest';
import { bankStatusLabel, bankTitle, connectBank, importMessage, needsReconnect, type BankApi, type BankItem } from './bank';

const item: BankItem = { itemId: 'item-1', connectorName: 'Pluggy Bank', status: 'UPDATED', lastSyncedAt: 1 };

function fakeApi(calls: string[]): BankApi {
  return {
    connectToken: async (itemId) => {
      calls.push(`token:${itemId ?? ''}`);
      return { accessToken: 'ct' };
    },
    registerItem: async (itemId) => {
      calls.push(`register:${itemId}`);
      return { item, imported: { created: 3, updated: 0 } };
    },
  };
}

describe('connectBank', () => {
  it('pede o token, abre o widget, registra o item e sincroniza, nessa ordem', async () => {
    const calls: string[] = [];
    const result = await connectBank(
      fakeApi(calls),
      async ({ connectToken, updateItem }) => {
        calls.push(`widget:${connectToken}:${updateItem ?? ''}`);
        return 'item-1';
      },
      async () => void calls.push('sync'),
    );
    expect(calls).toEqual(['token:', 'widget:ct:', 'register:item-1', 'sync']);
    expect(result?.imported.created).toBe(3);
  });

  it('reconectar passa o item para o token e para o widget', async () => {
    const calls: string[] = [];
    await connectBank(
      fakeApi(calls),
      async ({ updateItem }) => {
        calls.push(`widget:${updateItem}`);
        return updateItem ?? null;
      },
      async () => undefined,
      'item-9',
    );
    expect(calls.slice(0, 3)).toEqual(['token:item-9', 'widget:item-9', 'register:item-9']);
  });

  it('fechar o widget sem conectar não registra nem sincroniza', async () => {
    const calls: string[] = [];
    const result = await connectBank(fakeApi(calls), async () => null, async () => void calls.push('sync'));
    expect(result).toBeNull();
    expect(calls).toEqual(['token:']);
  });
});

describe('textos', () => {
  it('resume a importação', () => {
    expect(importMessage({ created: 0, updated: 0 })).toBe('Nenhuma transação nova.');
    expect(importMessage({ created: 1, updated: 0 })).toBe('1 lançamento novo.');
    expect(importMessage({ created: 12, updated: 2 })).toBe('12 lançamentos novos e 2 atualizados.');
    expect(importMessage({ created: 0, updated: 0, removed: 1 })).toBe('1 removido.');
    expect(importMessage({ created: 3, updated: 2, removed: 17 })).toBe('3 lançamentos novos, 2 atualizados e 17 removidos.');
  });

  it('mostra o banco e o conector só quando são diferentes', () => {
    expect(bankTitle({ ...item, connectorName: 'MeuPluggy', institution: 'Mercado Pago' })).toEqual({ name: 'Mercado Pago', via: 'MeuPluggy' });
    expect(bankTitle({ ...item, institution: 'Pluggy Bank' })).toEqual({ name: 'Pluggy Bank', via: null });
    expect(bankTitle({ ...item, institution: null })).toEqual({ name: 'Pluggy Bank', via: null });
  });

  it('traduz a situação do banco', () => {
    expect(bankStatusLabel('UPDATED')).toBe('Atualizado');
    expect(bankStatusLabel('LOGIN_ERROR')).toBe('Precisa entrar de novo');
    expect(bankStatusLabel('QUALQUER')).toBe('Desatualizado');
    expect(needsReconnect('LOGIN_ERROR')).toBe(true);
    expect(needsReconnect('UPDATED')).toBe(false);
  });
});
