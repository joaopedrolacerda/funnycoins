<script lang="ts">
  import Icon from './Icon.svelte';
  import Bar from './Bar.svelte';
  import { app } from '../lib/app.svelte';
  import { api, ApiError, type BankAccount, type UnavailableBank } from '../lib/api';
  import { cardBillCents, cardBillLabel, groupAccountsByBank } from '../lib/bankWallet';
  import { brl } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';

  interface WalletTotals {
    bankCents: number;
    invoicesCents: number;
    bankCount: number;
    cardCount: number;
  }

  let { onloaded }: { onloaded?: (totals: WalletTotals) => void } = $props();

  let accounts = $state<BankAccount[] | null>(null);
  let unavailable = $state<UnavailableBank[]>([]);
  let loading = $state(false);
  let error = $state('');
  let view = $state<'wallet' | 'cards'>('wallet');
  let selectedItemId = $state<string | null>(null);

  async function load(token: string) {
    loading = true;
    error = '';
    try {
      const response = await api.bankAccounts(token);
      accounts = response.accounts;
      unavailable = response.unavailable ?? [];
      if (!selectedItemId && response.accounts.length > 0) {
        selectedItemId = response.accounts[0].itemId;
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        accounts = null;
        unavailable = [];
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
      unavailable = [];
      return;
    }
    void load(token);
  });

  const groups = $derived(groupAccountsByBank(accounts ?? []));
  const creditCards = $derived((accounts ?? []).filter((a) => a.kind === 'CREDIT'));
  const bankAccounts = $derived((accounts ?? []).filter((a) => a.kind !== 'CREDIT'));
  const totalInvoices = $derived(creditCards.reduce((sum, a) => sum + cardBillCents(a), 0));
  const totalBank = $derived(bankAccounts.reduce((sum, a) => sum + a.balanceCents, 0));
  const activeGroup = $derived(groups.find((g) => g.itemId === selectedItemId) ?? groups[0] ?? null);

  $effect(() => {
    if (!onloaded) return;
    onloaded({
      bankCents: totalBank,
      invoicesCents: totalInvoices,
      bankCount: bankAccounts.length,
      cardCount: creditCards.length,
    });
  });
</script>

{#if app.session && accounts !== null && (accounts.length > 0 || unavailable.length > 0 || loading || error)}
  <section class="card wallet-section">
    <div class="wallet-header">
      <div>
        <h3><Icon name="creditCard" /> Carteira</h3>
        <p class="hint">Saldos separados por banco e por cartão.</p>
      </div>
      <div class="header-actions">
        {#if accounts.length > 0}
          <div class="chips" role="group" aria-label="Modo de visualização da carteira">
            <button type="button" class="chip small" class:selected={view === 'wallet'} onclick={() => (view = 'wallet')}>
              Por banco
            </button>
            <button type="button" class="chip small" class:selected={view === 'cards'} onclick={() => (view = 'cards')}>
              Todos ({creditCards.length + bankAccounts.length})
            </button>
          </div>
        {/if}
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
    </div>

    {#if error}
      <p class="expense" role="alert">{error}</p>
    {/if}

    {#if accounts.length > 0}
      <div class="summary-tiles">
        <div class="tile green-tile">
          <span class="tile-label"><Icon name="landmark" size="14px" /> Contas</span>
          <strong class="tile-value number">{privacy.mask(brl(totalBank))}</strong>
          <small>{bankAccounts.length} {bankAccounts.length === 1 ? 'conta bancária' : 'contas bancárias'}</small>
        </div>
        <div class="tile purple-tile">
          <span class="tile-label"><Icon name="creditCard" size="14px" /> Faturas em aberto</span>
          <strong class="tile-value number">{privacy.mask(brl(totalInvoices))}</strong>
          <small>{creditCards.length} {creditCards.length === 1 ? 'cartão de crédito' : 'cartões de crédito'}</small>
        </div>
      </div>

      {#if view === 'wallet'}
        <div class="wallet-stack" role="tablist" aria-label="Bancos conectados">
          {#each groups as group (group.itemId)}
            {@const isSelected = activeGroup?.itemId === group.itemId}
            <button
              type="button"
              role="tab"
              aria-selected={isSelected}
              class="wallet-card"
              class:selected={isSelected}
              style="--bank-color: {group.color}"
              onclick={() => (selectedItemId = group.itemId)}
            >
              <div class="wallet-card-top">
                <span class="wallet-bank">{group.institution}</span>
                <span class="status-pill"><Icon name="checkCircle" size="12px" /> Atualizado</span>
              </div>
              {#if isSelected}
                <div class="wallet-card-body">
                  <div>
                    <small>Saldo em conta</small>
                    <strong class="number">{privacy.mask(brl(group.bankBalanceCents))}</strong>
                  </div>
                  {#if group.creditCards.length > 0}
                    <div class="right">
                      <small>Faturas</small>
                      <strong class="number">{privacy.mask(brl(group.creditBalanceCents))}</strong>
                    </div>
                  {/if}
                </div>
                <div class="wallet-card-foot">
                  <span><Icon name="landmark" size="13px" /> {group.bankAccounts.length}</span>
                  <span><Icon name="creditCard" size="13px" /> {group.creditCards.length}</span>
                </div>
              {/if}
            </button>
          {/each}
        </div>

        {#if activeGroup}
          <div class="bank-detail">
            <h4>{activeGroup.institution}</h4>
            {#if activeGroup.creditCards.length > 0}
              <div class="cards-grid">
                {#each activeGroup.creditCards as card (card.id)}
                  {@const limit = card.creditLimitCents ?? 0}
                  {@const ratio = limit > 0 ? Math.min(1, Math.max(0, card.balanceCents / limit)) : 0}
                  <article class="bank-card credit" style="--bank-color: {activeGroup.color}">
                    <div class="card-top">
                      <span class="institution">{card.name}</span>
                      {#if card.number}
                        <span class="digits">•••• {card.number.slice(-4)}</span>
                      {/if}
                    </div>
                    <div class="card-amount">
                      <small class="hint">{cardBillLabel(card)}</small>
                      <strong class="number">{privacy.mask(brl(cardBillCents(card)))}</strong>
                    </div>
                    {#if limit > 0}
                      <Bar value={ratio} color={ratio > 0.85 ? 'var(--red)' : 'var(--orange)'} label="Uso do limite" />
                      <div class="card-foot">
                        <small class="hint">
                          Disponível: <span class="number">{privacy.mask(brl(card.availableCreditLimitCents ?? Math.max(0, limit - card.balanceCents)))}</span>
                        </small>
                        <small class="hint number">Limite: {privacy.mask(brl(limit))}</small>
                      </div>
                    {/if}
                  </article>
                {/each}
              </div>
            {/if}

            {#if activeGroup.bankAccounts.length > 0}
              <ul class="list accounts-list">
                {#each activeGroup.bankAccounts as account (account.id)}
                  <li>
                    <span class="icon"><Icon name="landmark" /></span>
                    <div class="grow">
                      <div>{account.name}</div>
                      <small class="hint">{account.number ? `Conta ${account.number}` : 'Conta corrente'}</small>
                    </div>
                    <strong class="number" class:income={account.balanceCents > 0}>{privacy.mask(brl(account.balanceCents))}</strong>
                  </li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}
      {:else}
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
                  <small class="hint">{cardBillLabel(card)}</small>
                  <strong class="number">{privacy.mask(brl(cardBillCents(card)))}</strong>
                </div>
                {#if limit > 0}
                  <Bar value={ratio} color={ratio > 0.85 ? 'var(--red)' : 'var(--orange)'} label="Uso do limite" />
                  <div class="card-foot">
                    <small class="hint">
                      Disponível: <span class="number">{privacy.mask(brl(card.availableCreditLimitCents ?? Math.max(0, limit - card.balanceCents)))}</span>
                    </small>
                    <small class="hint number">Limite: {privacy.mask(brl(limit))}</small>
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
                    {account.name}{account.number ? ` · ${account.number}` : ''}
                  </small>
                </div>
                <strong class="number" class:income={account.balanceCents > 0}>{privacy.mask(brl(account.balanceCents))}</strong>
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
    {/if}

    {#if unavailable.length > 0}
      <p class="hint reconnect-note">
        <Icon name="alert" size="14px" />
        Para ver saldos de {unavailable.map((b) => b.institution).join(', ')}, reconecte na aba <strong>Conta</strong>.
      </p>
    {/if}
  </section>
{/if}

<style>
  .wallet-section {
    display: grid;
    gap: 16px;
  }
  .wallet-header {
    display: flex;
    flex-wrap: wrap;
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
  .header-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .chips {
    display: flex;
    gap: 6px;
  }
  .summary-tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 10px;
  }
  .tile {
    display: grid;
    gap: 4px;
    padding: 14px 16px;
    border-radius: 16px;
    color: white;
  }
  .green-tile {
    background: linear-gradient(135deg, #169c5b, #0d7a5f);
  }
  .purple-tile {
    background: linear-gradient(135deg, #7444eb, #512ec7);
  }
  .tile-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.9;
  }
  .tile-value {
    font-size: 1.45rem;
  }
  .tile small {
    opacity: 0.85;
    font-size: 0.8rem;
  }
  .wallet-stack {
    display: grid;
  }
  .wallet-card {
    text-align: left;
    color: white;
    background: linear-gradient(135deg, var(--bank-color), color-mix(in srgb, var(--bank-color) 75%, #000));
    border-radius: 18px;
    padding: 14px 16px;
    border: 1px solid rgb(255 255 255 / 0.16);
    box-shadow: 0 -4px 14px rgb(0 0 0 / 0.16);
    display: grid;
    gap: 12px;
    transition: transform 0.16s ease, box-shadow 0.16s ease;
  }
  .wallet-card + .wallet-card {
    margin-top: -10px;
  }
  .wallet-card.selected {
    padding-bottom: 18px;
    box-shadow: 0 8px 22px rgb(0 0 0 / 0.22);
  }
  .wallet-card:not(.selected):hover {
    transform: translateY(-2px);
  }
  .wallet-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .wallet-bank {
    font-size: 1rem;
    font-weight: 700;
  }
  .status-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.72rem;
    font-weight: 600;
    padding: 3px 8px;
    border-radius: 99px;
    background: rgb(255 255 255 / 0.9);
    color: #166534;
  }
  .wallet-card-body {
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
  }
  .wallet-card-body small {
    display: block;
    font-size: 0.75rem;
    opacity: 0.85;
  }
  .wallet-card-body strong {
    font-size: 1.35rem;
  }
  .wallet-card-body .right {
    text-align: right;
  }
  .wallet-card-foot {
    display: flex;
    gap: 12px;
    font-size: 0.8rem;
    opacity: 0.9;
  }
  .wallet-card-foot span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .bank-detail {
    display: grid;
    gap: 10px;
  }
  .bank-detail h4 {
    margin: 0;
    font-size: 0.95rem;
    color: var(--muted);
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
    background: var(--surface-3);
  }
  .card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .institution {
    font-size: 0.8rem;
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
    font-size: 1.2rem;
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
  .reconnect-note {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
</style>
