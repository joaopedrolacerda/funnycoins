<script lang="ts">
  // Faturas mensais de todos os cartões: histórico fechado + parcelas futuras projetadas + categorias.
  import Icon from './Icon.svelte';
  import CategoryChart from './CategoryChart.svelte';
  import { app } from '../lib/app.svelte';
  import { api, ApiError, type CardBills } from '../lib/api';
  import { bankColor } from '../lib/bankWallet';
  import {
    aggregateMonthlyBills,
    billStatusLabel,
    defaultBillMonth,
    formatDueDay,
    missingBills,
  } from '../lib/cardBills';
  import { catalog } from '../lib/game';
  import { brl } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';

  const categoryTitle = (id: string) => catalog().categories.find((item) => item.id === id)?.title ?? id;

  let cards = $state<CardBills[] | null>(null);
  let missing = $state<string[]>([]);
  let loading = $state(false);
  let error = $state('');
  let selectedCard = $state<string>('all');
  let selectedMonth = $state<string | null>(null);

  async function load(token: string) {
    loading = true;
    error = '';
    try {
      const response = await api.bankBills(token);
      cards = response.cards;
      missing = missingBills(response);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 404) {
        cards = null;
      } else {
        error = failure instanceof Error ? failure.message : 'Não foi possível carregar as faturas.';
      }
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    const token = app.session?.token;
    if (!token) {
      cards = null;
      return;
    }
    void load(token);
  });

  const months = $derived(aggregateMonthlyBills(cards ?? [], selectedCard));
  const maxCents = $derived(Math.max(1, ...months.map((m) => m.totalCents)));

  $effect(() => {
    if (months.length === 0) {
      selectedMonth = null;
      return;
    }
    if (!selectedMonth || !months.some((m) => m.month === selectedMonth)) {
      selectedMonth = defaultBillMonth(months);
    }
  });

  const selectedIndex = $derived(months.findIndex((m) => m.month === selectedMonth));
  const current = $derived(selectedIndex >= 0 ? months[selectedIndex] : null);

  // Cada cartão fecha num dia: ao trocar, volta para a fatura aberta dele.
  function selectCard(accountId: string) {
    selectedCard = accountId;
    selectedMonth = defaultBillMonth(aggregateMonthlyBills(cards ?? [], accountId));
  }

  function stepMonth(delta: number) {
    const next = selectedIndex + delta;
    if (next >= 0 && next < months.length) selectedMonth = months[next].month;
  }

  const totalClosed = $derived(months.reduce((s, m) => s + m.closedCents, 0));
  const totalOpen = $derived(months.reduce((s, m) => s + m.openCents, 0));
  const totalProjected = $derived(months.reduce((s, m) => s + m.projectedCents, 0));

  /** Partes da barra, de cima para baixo. */
  const parts = (month: (typeof months)[number]) =>
    [
      { kind: 'projected', cents: month.projectedCents },
      { kind: 'open', cents: month.openCents },
      { kind: 'closed', cents: month.closedCents },
    ].filter((part) => part.cents > 0);

  function monthHint(month: (typeof months)[number]): string {
    if (month.items.length === 0) return 'Sem fatura neste mês';
    if (month.closedCents > 0 && month.openCents > 0) return 'Parte já fechou, parte ainda está aberta';
    if (month.openCents > 0) return 'Fatura aberta, ainda recebendo compras';
    if (month.projectedCents > 0) return 'Previsão pelas parcelas já compradas';
    return 'Por cartão';
  }
</script>

<div class="page">
  {#if !app.session}
    <section class="card">
      <h3 class="section-label"><Icon name="creditCard" size="14px" /> Faturas por mês</h3>
      <p class="hint">Entre na sua conta e conecte seus bancos em <strong>Conta</strong> para ver o histórico e a previsão das faturas.</p>
    </section>
  {:else if cards === null && !loading && !error}
    <section class="card">
      <h3 class="section-label"><Icon name="creditCard" size="14px" /> Faturas por mês</h3>
      <p class="hint">A integração com Open Finance não está ativa no servidor.</p>
    </section>
  {:else}
    <section class="card bills-shell">
      <div class="header">
        <div>
          <h3 class="section-label"><Icon name="creditCard" size="14px" /> Faturas por mês</h3>
          <p class="hint">Faturas fechadas, a que está aberta e a previsão das parcelas.</p>
        </div>
        <button
          type="button"
          class="secondary small"
          disabled={loading}
          onclick={() => app.session && void load(app.session.token)}
        >
          <Icon name="refresh" size="14px" />
          {loading ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>

      {#if error}
        <p class="expense" role="alert">{error}</p>
      {:else if missing.length > 0}
        <p class="expense" role="alert">
          Totais incompletos: não deu para buscar as faturas de {missing.join(', ')}. Toque em Atualizar; se continuar,
          reconecte na aba Conta.
        </p>
      {/if}

      {#if cards && cards.length > 0}
        <div class="chips" role="group" aria-label="Filtrar por cartão">
          <button
            type="button"
            class="chip small"
            class:selected={selectedCard === 'all'}
            onclick={() => selectCard('all')}
          >
            Todos ({cards.length})
          </button>
          {#each cards as card, index (card.accountId)}
            <button
              type="button"
              class="chip small card-chip"
              class:selected={selectedCard === card.accountId}
              onclick={() => selectCard(card.accountId)}
            >
              <span class="dot" style="background: {bankColor(card.institution, index)}" aria-hidden="true"></span>
              {card.institution}{card.number ? ` ••${card.number.slice(-4)}` : ''}
            </button>
          {/each}
        </div>
      {/if}

      {#if loading && months.length === 0}
        <p class="hint">Buscando faturas dos seus cartões…</p>
      {:else if months.length === 0}
        <p class="hint">Nenhuma fatura encontrada para os cartões conectados.</p>
      {:else}
        <div class="summary-row">
          <div class="summary-box">
            <small class="hint">Fechadas no período</small>
            <strong class="number">{privacy.mask(brl(totalClosed))}</strong>
          </div>
          <div class="summary-box open">
            <small class="hint">Em aberto agora</small>
            <strong class="number">{privacy.mask(brl(totalOpen))}</strong>
          </div>
          <div class="summary-box">
            <small class="hint">Parcelas previstas</small>
            <strong class="number">{privacy.mask(brl(totalProjected))}</strong>
          </div>
        </div>

        <div class="legend" aria-hidden="true">
          <span><i class="key closed"></i>Fechadas / pagas</span>
          <span><i class="key open"></i>Em aberto</span>
          <span><i class="key projected"></i>Previstas</span>
        </div>

        <div class="bars-scroll" role="listbox" aria-label="Faturas por mês">
          <div class="bars">
            {#each months as month (month.month)}
              {@const h = month.totalCents > 0 ? Math.max(6, Math.round((month.totalCents / maxCents) * 120)) : 2}
              {@const active = month.month === selectedMonth}
              <button
                type="button"
                role="option"
                aria-selected={active}
                class="bar-col"
                class:active
                onclick={() => (selectedMonth = month.month)}
                title="{month.longLabel}: {privacy.mask(brl(month.totalCents))}"
              >
                <span class="bar-val number">{privacy.hidden ? '••' : Math.round(month.totalCents / 100)}</span>
                <span class="bar-track">
                  <span class="bar-fill" style="height: {h}px">
                    {#each parts(month) as part (part.kind)}
                      <span class="bar-part {part.kind}" style="flex-grow: {part.cents}"></span>
                    {/each}
                  </span>
                </span>
                <span class="bar-lbl">{month.shortLabel}</span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </section>

    {#if current}
      <div class="detail-grid">
        <section class="card">
          <div class="detail-head">
            <div class="month-nav">
              <button
                type="button"
                class="icon-button"
                aria-label="Mês anterior"
                disabled={selectedIndex <= 0}
                onclick={() => stepMonth(-1)}
              >
                <Icon name="chevronLeft" size="18px" />
              </button>
              <div>
                <h3>{current.longLabel}</h3>
                <small class="hint">
                  {monthHint(current)}
                </small>
              </div>
              <button
                type="button"
                class="icon-button"
                aria-label="Próximo mês"
                disabled={selectedIndex >= months.length - 1}
                onclick={() => stepMonth(1)}
              >
                <Icon name="chevronRight" size="18px" />
              </button>
            </div>
            <strong class="month-total number">{privacy.mask(brl(current.totalCents))}</strong>
          </div>

          <ul class="list">
            {#each current.items as item (`${current.month}-${item.accountId}`)}
              {@const due = formatDueDay(item.dueDate)}
              <li>
                <span class="bank-dot" style="background: {item.color}" aria-hidden="true"></span>
                <div class="grow">
                  <div>
                    <strong>{item.institution}</strong>
                    <span class="hint"> · {item.name}{item.number ? ` •••• ${item.number.slice(-4)}` : ''}</span>
                  </div>
                  <small class="hint">
                    {#if due}Vence em {due}{:else}Parcelas/compras lançadas{/if}
                  </small>
                </div>
                <span class="status status-{item.status}">{billStatusLabel(item.status)}</span>
                <strong class="number">{privacy.mask(brl(item.amountCents))}</strong>
              </li>
            {/each}
          </ul>
        </section>

        <section class="card">
          <h3 class="section-label"><Icon name="pieChart" size="14px" /> Por categoria</h3>
          {#if current.categories.length > 0}
            <CategoryChart slices={current.categories} title={categoryTitle} />
          {:else}
            <p class="hint">Sem detalhamento por categoria neste mês.</p>
          {/if}
        </section>
      </div>
    {/if}
  {/if}
</div>

<style>
  .bills-shell {
    display: grid;
    gap: 14px;
  }
  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .header h3 {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .card-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 99px;
    flex-shrink: 0;
  }
  .summary-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 10px;
  }
  .summary-box {
    display: grid;
    gap: 2px;
    padding: 12px 14px;
    border-radius: 14px;
    background: var(--surface-3);
    border: 1px solid var(--border);
  }
  .summary-box strong {
    font-size: 1.2rem;
  }
  .summary-box.open strong {
    color: var(--series-out);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .key {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    display: inline-block;
  }
  .key.closed,
  .bar-part.closed {
    background: var(--series-in);
  }
  .key.open,
  .bar-part.open {
    background: var(--series-out);
  }
  .key.projected,
  .bar-part.projected {
    background: color-mix(in srgb, var(--series-out) 45%, var(--surface));
  }
  .bars-scroll {
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    min-width: max-content;
    padding: 8px 2px 2px;
  }
  .bar-col {
    background: none;
    color: var(--muted);
    padding: 6px 6px 4px;
    border-radius: 12px;
    display: grid;
    justify-items: center;
    gap: 6px;
    min-width: 52px;
    font-weight: 600;
  }
  .bar-col:hover {
    background: var(--surface-3);
  }
  .bar-col.active {
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    color: var(--text);
  }
  .bar-val {
    font-size: 0.68rem;
    color: var(--muted);
  }
  .bar-col.active .bar-val {
    color: var(--text);
  }
  .bar-track {
    height: 124px;
    display: flex;
    align-items: flex-end;
  }
  .bar-fill {
    width: 26px;
    border-radius: 8px 8px 4px 4px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background: var(--track);
    opacity: 0.8;
    transition: opacity 0.15s ease, transform 0.15s ease;
  }
  .bar-part {
    flex: 0 0 0;
  }
  .bar-col.active .bar-fill {
    opacity: 1;
    box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--accent);
  }
  .bar-lbl {
    font-size: 0.72rem;
    white-space: nowrap;
  }
  .detail-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 14px;
    align-items: start;
  }
  .detail-grid h3.section-label {
    margin: 0 0 12px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .detail-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }
  .month-nav {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .month-nav h3 {
    margin: 0;
  }
  .month-total {
    font-size: 1.45rem;
  }
  .bank-dot {
    width: 10px;
    height: 28px;
    border-radius: 99px;
    flex-shrink: 0;
  }
  .status {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 99px;
    white-space: nowrap;
  }
  .status-paid {
    background: color-mix(in srgb, var(--series-in) 16%, transparent);
    color: var(--series-in);
  }
  .status-closed {
    background: var(--track);
    color: var(--text);
  }
  .status-open,
  .status-projected {
    background: color-mix(in srgb, var(--series-out) 18%, transparent);
    color: var(--series-out);
  }
</style>
