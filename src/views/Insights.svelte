<script lang="ts">
  // Insights: como está o mês, para onde foi o dinheiro e o resumo do que se tem hoje.
  import Icon from '../components/Icon.svelte';
  import AssetsDonut from '../components/AssetsDonut.svelte';
  import CardsBalance from '../components/CardsBalance.svelte';
  import MonthlyBills from '../components/MonthlyBills.svelte';
  import FlowChart from '../components/FlowChart.svelte';
  import MonthHeadline from '../components/MonthHeadline.svelte';
  import MonthSpending from '../components/MonthSpending.svelte';
  import PurchasesModal from '../components/PurchasesModal.svelte';
  import CashFlow from './CashFlow.svelte';
  import Bills from './Bills.svelte';
  import Investments from './Investments.svelte';
  import { app } from '../lib/app.svelte';
  import { walletTotals } from '../lib/bankWallet';
  import { billKey, readIgnoredBills, type MatchedBill } from '../lib/billSuggestions';
  import { monthlyFlow } from '../lib/charts';
  import { monthKey } from '../lib/dates';
  import { catalog, type Snapshot } from '../lib/game';
  import { formatMonthTitle, shiftMonth, type SpendingGroupBy, type SpendingSlice } from '../lib/insights';
  import { brl } from '../lib/money';
  import { firstMonth, purchasesOf, reviewMonth, type MonthChange } from '../lib/monthReview';
  import { privacy } from '../lib/privacy.svelte';
  import type { SyncRecord } from '../lib/records';
  import { wallet } from '../lib/wallet.svelte';

  interface Props {
    snapshot: Snapshot;
    investPercent: number;
    ongain: () => void;
    onexpense: () => void;
    onaddBill: () => void;
    onaddInvestment: () => void;
  }

  let { snapshot, investPercent, ongain, onexpense, onaddBill, onaddInvestment }: Props = $props();

  type SubTab = 'overview' | 'bills' | 'flow' | 'assets';
  let sub = $state<SubTab>('overview');

  const now = Date.now();
  const currentMonth = monthKey(now);
  let month = $state(currentMonth);

  const entries = $derived(app.store.active('cashEntry'));
  const oldestMonth = $derived(firstMonth(entries, now));
  const review = $derived(
    reviewMonth(entries, month, now, {
      bills: app.store.active('bill').map((record) => record.data as MatchedBill),
      ignored: readIgnoredBills(),
    }),
  );
  const flow = $derived.by(() => {
    const [year, number] = month.split('-').map(Number);
    return monthlyFlow(
      entries.map((record) => record.data).filter((entry) => monthKey(entry.date) < currentMonth || entry.date <= now),
      new Date(year, number - 1, 15, 12).getTime(),
    );
  });
  const categoryTitle = (id: string) => catalog().categories.find((item) => item.id === id)?.title ?? id;

  $effect(() => {
    const token = app.session?.token;
    if (token) void wallet.load(token);
    else wallet.clear();
  });

  // O que se tem hoje. Sem os saldos dos bancos, o total sairia errado: mostra o motivo no lugar.
  const totals = $derived(walletTotals(wallet.accounts ?? []));
  const savedCents = $derived(snapshot.reserveBalanceCents + snapshot.investedTotalCents);
  const netWorth = $derived(Math.max(0, totals.bankCents) + Math.max(0, savedCents) - totals.invoicesCents);
  const withoutBill = $derived((wallet.accounts ?? []).filter((a) => a.kind === 'CREDIT' && a.openBillCents == null));
  const walletPending = $derived(wallet.accounts === null && wallet.loading);

  let detail = $state<{ title: string; sections: { label: string; entries: SyncRecord<'cashEntry'>[] }[] } | null>(null);

  function openChange(change: MonthChange) {
    if (change.kind === 'newBill') {
      const paid = entries
        .filter((e) => e.data.kind === 'expense' && e.data.date <= now && monthKey(e.data.date) <= month && billKey(e.data.title) === change.id)
        .toSorted((a, b) => b.data.date - a.data.date);
      detail = { title: change.name, sections: [{ label: 'Pagamentos', entries: paid }] };
      return;
    }
    const until = review.isCurrent ? ` até o dia ${review.day}` : '';
    detail = {
      title: categoryTitle(change.id),
      sections: [
        { label: formatMonthTitle(month), entries: purchasesOf(review.current, 'category', change.id) },
        { label: formatMonthTitle(review.previousMonth) + until, entries: purchasesOf(review.previous, 'category', change.id) },
      ],
    };
  }

  function openSpending(groupBy: SpendingGroupBy, item: SpendingSlice, shown: string[]) {
    detail = {
      title: item.label,
      sections: [{ label: formatMonthTitle(month), entries: purchasesOf(review.current, groupBy, item.id, shown) }],
    };
  }
</script>

<div class="page">
  <div class="subnav" role="tablist" aria-label="Seções de Insights">
    <button
      type="button"
      role="tab"
      aria-selected={sub === 'overview'}
      class:active={sub === 'overview'}
      onclick={() => (sub = 'overview')}
    >
      <Icon name="pieChart" size="15px" /> Visão geral
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={sub === 'bills'}
      class:active={sub === 'bills'}
      onclick={() => (sub = 'bills')}
    >
      <Icon name="creditCard" size="15px" /> Faturas
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={sub === 'flow'}
      class:active={sub === 'flow'}
      onclick={() => (sub = 'flow')}
    >
      <Icon name="arrowLeftRight" size="15px" /> Fluxo
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={sub === 'assets'}
      class:active={sub === 'assets'}
      onclick={() => (sub = 'assets')}
    >
      <Icon name="trendingUp" size="15px" /> Contas & Ativos
    </button>
  </div>

  {#if sub === 'overview'}
    <div class="month-nav">
      <button type="button" class="icon-button" aria-label="Mês anterior" disabled={month <= oldestMonth} onclick={() => (month = shiftMonth(month, -1))}>
        <Icon name="chevronLeft" size="20px" />
      </button>
      <strong aria-live="polite">{formatMonthTitle(month)}</strong>
      <button type="button" class="icon-button" aria-label="Próximo mês" disabled={month >= currentMonth} onclick={() => (month = shiftMonth(month, 1))}>
        <Icon name="chevronRight" size="20px" />
      </button>
    </div>

    {#if entries.length === 0}
      <section class="card">
        <h3>Ainda não há lançamentos</h3>
        <p class="hint">Registre um ganho ou um gasto em Fluxo, ou conecte um banco em Conta, para ver como está o seu mês.</p>
      </section>
    {:else}
      <MonthHeadline {review} {categoryTitle} onopen={openChange} />
      <MonthSpending entries={review.current} {categoryTitle} onopen={openSpending} />
      <section class="card">
        <h3 class="section-label"><Icon name="arrowLeftRight" size="14px" /> Seis meses até {formatMonthTitle(month).toLowerCase()}</h3>
        <FlowChart months={flow} />
      </section>
    {/if}

    <section class="card">
      <div class="card-head">
        <h3 class="section-label"><Icon name="landmark" size="14px" /> O que você tem hoje</h3>
        <button type="button" class="secondary small" onclick={() => (sub = 'assets')}>Ver tudo</button>
      </div>
      {#if walletPending}
        <p class="hint">Buscando os saldos dos bancos…</p>
      {:else if wallet.error && wallet.accounts === null}
        <p class="hint" role="alert">Não deu para carregar os saldos dos bancos: {wallet.error}</p>
      {:else}
        {#if totals.bankCount > 0}
          <div class="row"><span>Nas contas</span><span class="number">{privacy.mask(brl(totals.bankCents))}</span></div>
        {/if}
        <div class="row"><span>Reserva e investimentos</span><span class="number">{privacy.mask(brl(savedCents))}</span></div>
        {#if totals.cardCount > 0}
          <div class="row"><span>Faturas em aberto</span><span class="number">{privacy.mask(brl(-totals.invoicesCents))}</span></div>
        {/if}
        <div class="row"><strong>Patrimônio líquido</strong><strong class="number" class:expense={netWorth < 0}>{privacy.mask(brl(netWorth))}</strong></div>
        {#if withoutBill.length > 0}
          <p class="hint">
            Sem a fatura de {withoutBill.map((card) => card.institution).join(', ')}: entrou o limite usado, que pode ser maior.
          </p>
        {/if}
        {#if wallet.unavailable.length > 0}
          <p class="hint">Sem os saldos de {wallet.unavailable.map((bank) => bank.institution).join(', ')}: reconecte na aba Conta.</p>
        {/if}
      {/if}
    </section>
  {:else if sub === 'bills'}
    <MonthlyBills />
  {:else if sub === 'flow'}
    <CashFlow {snapshot} {ongain} {onexpense} />
  {:else}
    <div class="assets-stack">
      <AssetsDonut
        bankCents={totals.bankCents}
        reserveCents={snapshot.reserveBalanceCents}
        investedCents={snapshot.investedTotalCents}
        invoicesCents={totals.invoicesCents}
      />
      <CardsBalance />
      <Bills {snapshot} onadd={onaddBill} />
      <Investments {snapshot} {investPercent} onadd={onaddInvestment} />
    </div>
  {/if}
</div>

{#if detail}
  <PurchasesModal {...detail} onclose={() => (detail = null)} />
{/if}

<style>
  .subnav {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px;
    border-radius: 99px;
    background: var(--surface);
    border: 1px solid var(--border);
    width: fit-content;
  }
  .subnav button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    border-radius: 99px;
    background: transparent;
    color: var(--muted);
    font-size: 0.88rem;
    font-weight: 600;
  }
  .subnav button.active {
    background: var(--accent);
    color: white;
  }
  /* Sem isto, o gráfico alarga os cartões além da tela no celular. */
  .page > :global(*) {
    min-width: 0;
  }
  .month-nav {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .month-nav strong {
    min-width: 11.5rem;
    text-align: center;
    font-size: 1.1rem;
  }
  .card h3.section-label {
    margin: 0 0 12px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 8px;
  }
  .card-head h3.section-label {
    margin-bottom: 2px;
  }
  .assets-stack {
    display: grid;
    gap: 18px;
  }
</style>
