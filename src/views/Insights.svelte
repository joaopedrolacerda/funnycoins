<script lang="ts">
  // Central de Insights inspirada no Pluggy Passport: Visão geral, Fluxo e Contas & Ativos.
  import Icon from '../components/Icon.svelte';
  import CardsBalance from '../components/CardsBalance.svelte';
  import FlowChart from '../components/FlowChart.svelte';
  import CategoryChart from '../components/CategoryChart.svelte';
  import PaceChart from '../components/PaceChart.svelte';
  import NetChart from '../components/NetChart.svelte';
  import CashFlow from './CashFlow.svelte';
  import Bills from './Bills.svelte';
  import Investments from './Investments.svelte';
  import { app } from '../lib/app.svelte';
  import { expensesByCategory, monthPace, monthlyFlow } from '../lib/charts';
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

  type SubTab = 'overview' | 'flow' | 'assets';
  let sub = $state<SubTab>('overview');

  const entries = $derived(app.store.active('cashEntry').map((record) => record.data));
  const flow = $derived(monthlyFlow(entries, Date.now()));
  const slices = $derived(expensesByCategory(entries, Date.now()));
  const pace = $derived(monthPace(entries, Date.now()));
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(Date.now());
  const categoryTitle = (id: string) =>
    id === 'rest' ? 'Demais categorias' : (catalog().categories.find((item) => item.id === id)?.title ?? id);

  const monthNet = $derived(snapshot.monthIncomeCents - snapshot.monthExpenseCents);
  const totalAssets = $derived(snapshot.reserveBalanceCents + snapshot.investedTotalCents);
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
    <div class="hero-tiles">
      <div class="tile pink-tile">
        <span class="tile-label"><Icon name="shieldCheck" size="14px" /> Patrimônio (Reserva + Ativos)</span>
        <strong class="tile-value number">{privacy.mask(brl(totalAssets))}</strong>
        <small>
          Reserva {privacy.mask(brl(snapshot.reserveBalanceCents))} · Investido {privacy.mask(brl(snapshot.investedTotalCents))}
        </small>
      </div>
      <div class="tile blue-tile">
        <span class="tile-label"><Icon name="barChart" size="14px" /> Mês atual ({monthName})</span>
        <strong class="tile-value number">{privacy.mask(brl(monthNet))}</strong>
        <small>
          Entradas {privacy.mask(brl(snapshot.monthIncomeCents))} · Saídas {privacy.mask(brl(snapshot.monthExpenseCents))}
        </small>
      </div>
    </div>

    <CardsBalance />

    {#if entries.length > 0}
      <div class="charts-grid">
        <section class="card">
          <h3>Ritmo dos gastos em {monthName}</h3>
          <PaceChart {pace} />
        </section>

        <section class="card">
          <h3>Gastos de {monthName}</h3>
          {#if slices.length > 0}
            <CategoryChart {slices} title={categoryTitle} />
          {:else}
            <p class="hint">Nenhum gasto registrado este mês.</p>
          {/if}
        </section>

        <section class="card">
          <h3>Quanto sobrou por mês</h3>
          <NetChart months={flow} />
        </section>

        <section class="card">
          <h3>Entradas e saídas</h3>
          <FlowChart months={flow} />
        </section>
      </div>
    {/if}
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
  .hero-tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
  }
  .tile {
    display: grid;
    gap: 4px;
    padding: 16px 18px;
    border-radius: 18px;
    color: white;
  }
  .pink-tile {
    background: linear-gradient(135deg, #e11d48, #be185d);
  }
  .blue-tile {
    background: linear-gradient(135deg, #0284c7, #1d4ed8);
  }
  .tile-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.76rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.9;
  }
  .tile-value {
    font-size: 1.55rem;
  }
  .tile small {
    opacity: 0.88;
    font-size: 0.8rem;
  }
  .charts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 14px;
  }
  .assets-stack {
    display: grid;
    gap: 18px;
  }
</style>
