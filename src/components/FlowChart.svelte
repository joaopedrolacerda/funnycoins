<script lang="ts">
  // Entradas, saídas e sobra por mês, em barras lado a lado, com dica ao passar o mouse (ou focar pelo teclado).
  import { brl } from '../lib/money';
  import { compactBrl, niceMax, type MonthFlow } from '../lib/charts';
  import { privacy } from '../lib/privacy.svelte';

  let { months }: { months: MonthFlow[] } = $props();

  // Largura medida em pixels e altura fixa: o texto do eixo não cresce nem encolhe com a tela.
  let width = $state(340);
  const height = 198;
  const pad = { top: 8, right: 4, bottom: 40, left: 56 };
  const plotW = $derived(Math.max(width - pad.left - pad.right, 60));
  const plotH = height - pad.top - pad.bottom;

  const top = $derived(niceMax(Math.max(0, ...months.flatMap((m) => [m.incomeCents, m.expenseCents]))));
  const ticks = $derived([0, top / 2, top]);
  const groupW = $derived(plotW / Math.max(months.length, 1));
  const barW = $derived(Math.max(4, Math.min(16, (groupW - 16) / 2)));
  const y = (cents: number) => pad.top + plotH - (cents / top) * plotH;

  /** Barra com as pontas de cima arredondadas (4px) e a base reta, presa no eixo. */
  function bar(x: number, cents: number): string {
    const h = (cents / top) * plotH;
    if (h <= 0) return '';
    const r = Math.min(4, h, barW / 2);
    const yTop = pad.top + plotH - h;
    const base = pad.top + plotH;
    return `M${x},${base}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + barW - r}Q${x + barW},${yTop} ${x + barW},${yTop + r}V${base}Z`;
  }

  const net = (month: MonthFlow) => month.incomeCents - month.expenseCents;

  let active = $state<number | null>(null);
  const tip = $derived(active == null ? null : months[active]);
  const tipLeft = $derived(active == null ? 0 : ((pad.left + groupW * (active + 0.5)) / width) * 100);
</script>

<div class="flow-chart">
  <div class="legend" aria-hidden="true">
    <span><i class="swatch income"></i>Entradas</span>
    <span><i class="swatch expense"></i>Saídas</span>
  </div>

  <div class="plot" bind:clientWidth={width}>
    <svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label="Entradas e saídas dos últimos {months.length} meses">
      {#each ticks as tick (tick)}
        <line class="grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text class="axis" x={pad.left - 6} y={y(tick)} text-anchor="end" dominant-baseline="middle">{compactBrl(tick)}</text>
      {/each}

      <text class="axis" x={pad.left - 6} y={height - 6} text-anchor="end">Sobra</text>

      {#each months as month, i (month.key)}
        {@const x0 = pad.left + groupW * i + (groupW - (barW * 2 + 2)) / 2}
        <g class:dim={active != null && active !== i}>
          <path class="income" d={bar(x0, month.incomeCents)} />
          <path class="expense" d={bar(x0 + barW + 2, month.expenseCents)} />
        </g>
        <text class="axis" x={pad.left + groupW * (i + 0.5)} y={height - 24} text-anchor="middle">{month.label}</text>
        <text class="axis net" class:short={net(month) < 0} x={pad.left + groupW * (i + 0.5)} y={height - 6} text-anchor="middle"
          >{privacy.hidden ? '••' : `${net(month) < 0 ? '−' : ''}${compactBrl(Math.abs(net(month))).replace('R$ ', '')}`}</text
        >
        <!-- Área de toque maior que as barras: o mês inteiro. -->
        <rect
          class="hit"
          x={pad.left + groupW * i}
          y={pad.top}
          width={groupW}
          height={plotH}
          tabindex="0"
          role="button"
          aria-label="{month.longLabel}: entradas {brl(month.incomeCents)}, saídas {brl(month.expenseCents)}"
          onpointerenter={() => (active = i)}
          onpointerleave={() => (active = null)}
          onfocus={() => (active = i)}
          onblur={() => (active = null)}
        />
      {/each}
    </svg>

    {#if tip}
      <div class="tooltip" style="left: {tipLeft}%" class:right={tipLeft > 60} class:left={tipLeft < 40} role="status">
        <strong>{tip.longLabel}</strong>
        <span><i class="swatch income"></i>Entradas <b>{privacy.mask(brl(tip.incomeCents))}</b></span>
        <span><i class="swatch expense"></i>Saídas <b>{privacy.mask(brl(tip.expenseCents))}</b></span>
        <span class="result">Resultado <b>{privacy.mask(brl(tip.incomeCents - tip.expenseCents))}</b></span>
      </div>
    {/if}
  </div>

  <!-- A classe vai na div: tabela ignora a largura de 1px e criaria rolagem lateral. -->
  <div class="sr-only">
    <table>
      <caption>Entradas e saídas por mês</caption>
      <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Sobra</th></tr></thead>
      <tbody>
        {#each months as month (month.key)}
          <tr><td>{month.longLabel}</td><td>{brl(month.incomeCents)}</td><td>{brl(month.expenseCents)}</td><td>{brl(net(month))}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  /* Cores validadas para daltonismo e contraste (azul e laranja da paleta de referência), em claro e escuro. */
  .flow-chart {
    --series-income: var(--series-in);
    --series-expense: var(--series-out);
    position: relative;
  }
  .legend {
    display: flex;
    gap: 14px;
    font-size: 0.85rem;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .legend span,
  .tooltip span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .swatch {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    display: inline-block;
  }
  .swatch.income,
  path.income {
    background: var(--series-income);
    fill: var(--series-income);
  }
  .swatch.expense,
  path.expense {
    background: var(--series-expense);
    fill: var(--series-expense);
  }
  .plot {
    position: relative;
  }
  svg {
    display: block;
    overflow: visible;
  }
  .grid {
    stroke: var(--border);
    stroke-width: 1;
  }
  .axis {
    fill: var(--muted);
    font-size: 11px;
  }
  g {
    transition: opacity 0.15s;
  }
  g.dim {
    opacity: 0.35;
  }
  .hit {
    fill: transparent;
    cursor: pointer;
    outline: none;
  }
  .hit:focus-visible {
    stroke: var(--accent);
    stroke-width: 1.5;
  }
  .tooltip {
    position: absolute;
    top: 0;
    translate: -50% 0;
    display: grid;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--surface-3);
    border: 1px solid var(--border);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.12);
    font-size: 0.8rem;
    white-space: nowrap;
    pointer-events: none;
    z-index: 1;
  }
  .tooltip.right {
    translate: -100% 0;
  }
  .tooltip.left {
    translate: 0 0;
  }
  .tooltip b {
    margin-left: auto;
    padding-left: 8px;
  }
  .tooltip .result {
    padding-top: 4px;
    border-top: 1px solid var(--border);
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
  .axis.net {
    font-weight: 700;
    fill: var(--text);
  }
  .axis.net.short {
    fill: var(--series-out);
  }
</style>
