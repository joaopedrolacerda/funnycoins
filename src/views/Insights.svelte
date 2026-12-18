<script lang="ts">
  // Central de Insights inspirada no Pluggy Passport, Copilot Money e Mercury.
  import Icon from '../components/Icon.svelte';
  import AssetsDonut from '../components/AssetsDonut.svelte';
  import CardsBalance from '../components/CardsBalance.svelte';
  import MonthlyBills from '../components/MonthlyBills.svelte';
  import FlowChart from '../components/FlowChart.svelte';
  import CategoryChart from '../components/CategoryChart.svelte';
  import TopSpendingChart from '../components/TopSpendingChart.svelte';
  import PaceChart from '../components/PaceChart.svelte';
  import NetChart from '../components/NetChart.svelte';
  import CashFlow from './CashFlow.svelte';
  import Bills from './Bills.svelte';
  import Investments from './Investments.svelte';
  import { app } from '../lib/app.svelte';
  import { suggestBills, type MatchedBill } from '../lib/billSuggestions';
  import { monthPace, monthlyFlow } from '../lib/charts';
  import { formatDate } from '../lib/dates';
  import { categoryIcon } from '../lib/icons';
  import { expensesByCategoryWithDiff, savingsRate, topExpensesOfMonth } from '../lib/insights';
  import { catalog, type Snapshot } from '../lib/game';
  import { brl } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';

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

  let walletTotals = $state({ bankCents: 0, invoicesCents: 0, bankCount: 0, cardCount: 0 });

  const entryRecords = $derived(app.store.active('cashEntry'));
  const entries = $derived(entryRecords.map((record) => record.data));
  const flow = $derived(monthlyFlow(entries, Date.now()));
  const slices = $derived(expensesByCategoryWithDiff(entries, Date.now()));
  const topExpenses = $derived(topExpensesOfMonth(entryRecords, Date.now(), 5));
  const pace = $derived(monthPace(entries, Date.now()));
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(Date.now());
  const categoryTitle = (id: string) =>
    id === 'rest' ? 'Demais categorias' : (catalog().categories.find((item) => item.id === id)?.title ?? id);

  const monthNet = $derived(snapshot.monthIncomeCents - snapshot.monthExpenseCents);
  const savedPct = $derived(savingsRate(snapshot.monthIncomeCents, snapshot.monthExpenseCents));
  const totalAssets = $derived(walletTotals.bankCents + snapshot.reserveBalanceCents + snapshot.investedTotalCents);

  // Recorrentes: contas fixas cadastradas + sugestões detectadas nos lançamentos.
  const fixedBills = $derived(app.store.active('bill'));
  const suggestedRecurring = $derived(
    suggestBills(
      entries,
      fixedBills.map((r) => r.data as MatchedBill),
      Date.now(),
    ),
  );
  const recurringItems = $derived([
    ...fixedBills.map((b) => ({
      id: b.id,
      title: b.data.name,
      amountCents: b.data.amountCents,
      subtitle: `Todo dia ${b.data.dueDay}`,
      kind: 'fixed' as const,
    })),
    ...suggestedRecurring.map((s) => ({
      id: `sug:${s.key}`,
      title: s.name,
      amountCents: s.amountCents,
      subtitle: `Sugestão · ${s.paidMonths.length} meses seguidos`,
      kind: 'suggested' as const,
    })),
  ]);
  const recurringTotalCents = $derived(recurringItems.reduce((sum, item) => sum + item.amountCents, 0));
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
    <div class="bento-hero">
      <div class="kpi-stack">
        <div class="tile pink-tile">
          <span class="tile-label"><Icon name="shieldCheck" size="14px" /> Ativos</span>
          <strong class="tile-value number">{privacy.mask(brl(totalAssets))}</strong>
          <small>
            Contas {privacy.mask(brl(walletTotals.bankCents))} · Reserva & Ativos {privacy.mask(brl(snapshot.reserveBalanceCents + snapshot.investedTotalCents))}
          </small>
        </div>

        <div class="tile purple-tile">
          <span class="tile-label"><Icon name="creditCard" size="14px" /> Faturas em aberto</span>
          <strong class="tile-value number">{privacy.mask(brl(walletTotals.invoicesCents))}</strong>
          <small>
            {walletTotals.cardCount} {walletTotals.cardCount === 1 ? 'cartão conectado' : 'cartões conectados'}
          </small>
        </div>

        <div class="tile blue-tile">
          <span class="tile-label"><Icon name="barChart" size="14px" /> Mês atual ({monthName})</span>
          <strong class="tile-value number">{privacy.mask(brl(monthNet))}</strong>
          <small>
            Entradas {privacy.mask(brl(snapshot.monthIncomeCents))} · Saídas {privacy.mask(brl(snapshot.monthExpenseCents))}
            {#if savedPct !== null}
              {' · '}{savedPct >= 0 ? `Guardou ${savedPct}%` : `Gastou ${-savedPct}% além`}
            {/if}
          </small>
        </div>
      </div>

      <AssetsDonut
        bankCents={walletTotals.bankCents}
        reserveCents={snapshot.reserveBalanceCents}
        investedCents={snapshot.investedTotalCents}
        invoicesCents={walletTotals.invoicesCents}
      />
    </div>

    <CardsBalance onloaded={(totals) => (walletTotals = totals)} />

    {#if entries.length > 0}
      <TopSpendingChart {entries} {categoryTitle} />
    {/if}

    {#if entries.length > 0 || recurringItems.length > 0}
      <div class="bento-grid">
        {#if entries.length > 0}
          <section class="card">
            <h3 class="section-label"><Icon name="pieChart" size="14px" /> Principais categorias</h3>
            {#if slices.length > 0}
              <CategoryChart {slices} title={categoryTitle} />
            {:else}
              <p class="hint">Nenhum gasto registrado este mês.</p>
            {/if}
          </section>

          <section class="card">
            <h3 class="section-label"><Icon name="arrowUp" size="14px" /> Maiores gastos do mês</h3>
            {#if topExpenses.length === 0}
              <p class="hint">Nenhum gasto registrado este mês.</p>
            {:else}
              <ul class="list">
                {#each topExpenses as item (item.id)}
                  <li>
                    <span class="cat-badge"><Icon name={categoryIcon[item.data.category] ?? 'circle'} size="16px" /></span>
                    <div class="grow">
                      <div class="truncate">{item.data.title}</div>
                      <small class="hint">{formatDate(item.data.date)} · {categoryTitle(item.data.category)}</small>
                    </div>
                    <strong class="number">{privacy.mask(brl(item.data.amountCents))}</strong>
                  </li>
                {/each}
              </ul>
            {/if}
          </section>
        {/if}

        <section class="card">
          <div class="card-head">
            <div>
              <h3 class="section-label"><Icon name="receipt" size="14px" /> Assinaturas e recorrentes</h3>
              {#if recurringItems.length > 0}
                <p class="hint">Por mês: <strong class="number">{privacy.mask(brl(recurringTotalCents))}</strong></p>
              {/if}
            </div>
            <button type="button" class="secondary small" onclick={() => (sub = 'assets')}>Gerenciar</button>
          </div>
          {#if recurringItems.length === 0}
            <p class="hint">Cadastre suas contas fixas em Contas & Ativos para acompanhar o custo mensal recorrente.</p>
          {:else}
            <ul class="list">
              {#each recurringItems.slice(0, 5) as item (item.id)}
                <li>
                  <div class="grow">
                    <div class="truncate">{item.title}</div>
                    <small class="hint">{item.subtitle}</small>
                  </div>
                  <strong class="number">{privacy.mask(brl(item.amountCents))}</strong>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        {#if entries.length > 0}
          <section class="card">
            <h3 class="section-label"><Icon name="trendingUp" size="14px" /> Ritmo dos gastos em {monthName}</h3>
            <PaceChart {pace} />
          </section>

          <section class="card">
            <h3 class="section-label"><Icon name="barChart" size="14px" /> Quanto sobrou por mês</h3>
            <NetChart months={flow} />
          </section>

          <section class="card">
            <h3 class="section-label"><Icon name="arrowLeftRight" size="14px" /> Entradas e saídas</h3>
            <FlowChart months={flow} />
          </section>
        {/if}
      </div>
    {/if}
  {:else if sub === 'bills'}
    <MonthlyBills />
  {:else if sub === 'flow'}
    <CashFlow {snapshot} {ongain} {onexpense} />
  {:else}
    <div class="assets-stack">
      <Bills {snapshot} onadd={onaddBill} />
      <Investments {snapshot} {investPercent} onadd={onaddInvestment} />
    </div>
  {/if}
</div>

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
  .bento-hero {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 14px;
    align-items: stretch;
  }
  .kpi-stack {
    display: grid;
    gap: 10px;
  }
  .tile {
    display: grid;
    gap: 3px;
    padding: 15px 18px;
    border-radius: 18px;
    color: white;
  }
  .pink-tile {
    background: linear-gradient(135deg, #e11d48, #be185d);
  }
  .purple-tile {
    background: linear-gradient(135deg, #7444eb, #512ec7);
  }
  .blue-tile {
    background: linear-gradient(135deg, #0284c7, #1d4ed8);
  }
  .tile-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    opacity: 0.92;
  }
  .tile-value {
    font-size: 1.48rem;
  }
  .tile small {
    opacity: 0.88;
    font-size: 0.78rem;
  }
  .bento-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 14px;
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
  .cat-badge {
    width: 32px;
    height: 32px;
    border-radius: 99px;
    background: var(--surface-3);
    border: 1px solid var(--border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    flex-shrink: 0;
  }
  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .assets-stack {
    display: grid;
    gap: 18px;
  }
</style>
