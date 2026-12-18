<script lang="ts">
  import Icon from './Icon.svelte';
  import Bar from './Bar.svelte';
  import { app } from '../lib/app.svelte';
  import { api, ApiError, type BankAccount } from '../lib/api';
  import { brl } from '../lib/money';

  let accounts = $state<BankAccount[] | null>(null);
  let loading = $state(false);
  let error = $state('');

  async function load(token: string) {
    loading = true;
    error = '';
    try {
      accounts = (await api.bankAccounts(token)).accounts;
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        accounts = null;
      } else {
        error = failure instanceof Error ? failure.message : 'Não foi possível carregar os saldos.';
      }
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    const token = app.session?.token;
    if (!token) {
      accounts = null;
      return;
    }
    void load(token);
  });

  const creditCards = $derived((accounts ?? []).filter((a) => a.kind === 'CREDIT'));
  const bankAccounts = $derived((accounts ?? []).filter((a) => a.kind !== 'CREDIT'));
  const totalInvoices = $derived(creditCards.reduce((sum, a) => sum + a.balanceCents, 0));
  const totalBank = $derived(bankAccounts.reduce((sum, a) => sum + a.balanceCents, 0));
</script>

{#if app.session && accounts !== null && (accounts.length > 0 || loading || error)}
  <section class="card wallet-section">
    <div class="wallet-header">
      <div>
        <h3><Icon name="creditCard" /> Cartões e contas</h3>
        {#if accounts.length > 0}
          <p class="hint">
            {#if creditCards.length > 0}
              Faturas: <strong class="number">{brl(totalInvoices)}</strong>
            {/if}
            {#if creditCards.length > 0 && bankAccounts.length > 0}
              {' · '}
            {/if}
            {#if bankAccounts.length > 0}
              Em conta: <strong class="number income">{brl(totalBank)}</strong>
            {/if}
          </p>
        {/if}
      </div>
      <button
        type="button"
        class="secondary small"
        disabled={loading}
        onclick={() => app.session && void load(app.session.token)}
        aria-label="Atualizar saldos dos cartões"
      >
        <Icon name="refresh" size="14px" />
        {loading ? 'Atualizando…' : 'Atualizar'}
      </button>
    </div>

    {#if error}
      <p class="expense" role="alert">{error}</p>
    {/if}

    {#if creditCards.length > 0}
      <div class="cards-grid">
        {#each creditCards as card (card.id)}
          {@const limit = card.creditLimitCents ?? 0}
          {@const ratio = limit > 0 ? Math.min(1, Math.max(0, card.balanceCents / limit)) : 0}
          <article class="bank-card credit">
            <div class="card-top">
              <span class="institution">{card.institution}</span>
              {#if card.number}
                <span class="digits">•••• {card.number.slice(-4)}</span>
              {/if}
            </div>
            <div class="card-name">{card.name}</div>
            <div class="card-amount">
              <small class="hint">Fatura atual</small>
              <strong class="number">{brl(card.balanceCents)}</strong>
            </div>
            {#if limit > 0}
              <Bar value={ratio} color={ratio > 0.85 ? 'var(--red)' : 'var(--orange)'} label="Uso do limite" />
              <div class="card-foot">
                <small class="hint">
                  Disponível: <span class="number">{brl(card.availableCreditLimitCents ?? Math.max(0, limit - card.balanceCents))}</span>
                </small>
                <small class="hint number">Limite: {brl(limit)}</small>
              </div>
            {/if}
          </article>
        {/each}
      </div>
    {/if}

    {#if bankAccounts.length > 0}
      <ul class="list accounts-list">
        {#each bankAccounts as account (account.id)}
          <li>
            <span class="icon"><Icon name="landmark" /></span>
            <div class="grow">
              <div>{account.institution}</div>
              <small class="hint">
                {account.name}{account.number ? ` · •••• ${account.number.slice(-4)}` : ''}
              </small>
            </div>
            <strong class="number" class:income={account.balanceCents > 0}>{brl(account.balanceCents)}</strong>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .wallet-section {
    display: grid;
    gap: 14px;
  }
  .wallet-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .wallet-header h3 {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 12px;
  }
  .bank-card {
    display: grid;
    gap: 8px;
    padding: 14px;
    border-radius: 16px;
    border: 1px solid var(--border);
    background: linear-gradient(145deg, color-mix(in srgb, var(--accent) 9%, var(--surface)), var(--surface-3));
  }
  .card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .institution {
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--accent);
  }
  .digits {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .card-name {
    font-weight: 600;
    font-size: 0.95rem;
  }
  .card-amount {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .card-amount strong {
    font-size: 1.25rem;
  }
  .card-foot {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .accounts-list {
    border-top: 1px solid var(--border);
    padding-top: 4px;
  }
</style>
