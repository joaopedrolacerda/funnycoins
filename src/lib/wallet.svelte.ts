// Saldos dos bancos conectados, buscados uma vez e usados pela Visão geral e pela Carteira.

import { api, ApiError, type BankAccount, type UnavailableBank } from './api';

class Wallet {
  /** Nulo enquanto não carregou, ou quando a integração com bancos está desligada. */
  accounts = $state<BankAccount[] | null>(null);
  unavailable = $state<UnavailableBank[]>([]);
  loading = $state(false);
  error = $state('');
  #request = 0;

  clear() {
    this.#request += 1;
    this.accounts = null;
    this.unavailable = [];
    this.loading = false;
    this.error = '';
  }

  async load(token: string) {
    const request = ++this.#request;
    this.loading = true;
    this.error = '';
    try {
      const response = await api.bankAccounts(token);
      // Saiu da conta ou pediu de novo enquanto carregava: esta resposta não vale mais.
      if (request !== this.#request) return;
      this.accounts = response.accounts;
      this.unavailable = response.unavailable ?? [];
    } catch (failure) {
      if (request !== this.#request) return;
      if (failure instanceof ApiError && failure.status === 404) {
        this.accounts = null;
        this.unavailable = [];
      } else {
        this.error = failure instanceof Error ? failure.message : 'Não foi possível carregar os saldos.';
      }
    } finally {
      if (request === this.#request) this.loading = false;
    }
  }
}

export const wallet = new Wallet();
