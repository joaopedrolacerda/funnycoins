<script lang="ts">
  // Quanto sobrou (ou faltou) em cada mês: entradas menos saídas, com o zero no meio.
  import { brl } from '../lib/money';
  import { compactBrl, niceMax, type MonthFlow } from '../lib/charts';

  let { months }: { months: MonthFlow[] } = $props();

  let width = $state(340);
  const height = 170;
  const pad = { top: 8, right: 4, bottom: 22, left: 56 };
  const plotW = $derived(Math.max(width - pad.left - pad.right, 60));
  const plotH = height - pad.top - pad.bottom;

  const nets = $derived(months.map((m) => m.incomeCents - m.expenseCents));
  const top = $derived(niceMax(Math.max(1, ...nets.map(Math.abs))));
  const zero = pad.top + plotH / 2;
  const y = (cents: number) => zero - (cents / top) * (plotH / 2);
  const groupW = $derived(plotW / Math.max(months.length, 1));
  const barW = $derived(Math.max(6, Math.min(28, groupW - 18)));

  /** Barra presa no zero, com a ponta de fora arredondada (4px). */
  function bar(x: number, cents: number): string {
    const h = Math.abs((cents / top) * (plotH / 2));
    if (h < 0.5) return '';
    const r = Math.min(4, h, barW / 2);
    if (cents > 0) {
      const t = zero - h;
      return `M${x},${zero}V${t + r}Q${x},${t} ${x + r},${t}H${x + barW - r}Q${x + barW},${t} ${x + barW},${t + r}V${zero}Z`;
    }
    const b = zero + h;
    return `M${x},${zero}V${b - r}Q${x},${b} ${x + r},${b}H${x + barW - r}Q${x + barW},${b} ${x + barW},${b - r}V${zero}Z`;
  }

  let active = $state<number | null>(null);
  const tipLeft = $derived(active == null ? 0 : ((pad.left + groupW * (active + 0.5)) / width) * 100);
</script>

<div class="net">
  <div class="legend" aria-hidden="true">
    <span><i class="swatch up"></i>Sobrou</span>
    <span><i class="swatch down"></i>Faltou</span>
  </div>

  <div class="plot" bind:clientWidth={width}>
    <svg {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label="Quanto sobrou por mês nos últimos {months.length} meses">
      {#each [top, -top] as tick (tick)}
        <line class="grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text class="axis" x={pad.left - 6} y={y(tick)} text-anchor="end" dominant-baseline="middle"
          >{tick < 0 ? '-' : ''}{compactBrl(Math.abs(tick))}</text
        >
      {/each}
      <line class="zero" x1={pad.left} x2={width - pad.right} y1={zero} y2={zero} />
      <text class="axis" x={pad.left - 6} y={zero} text-anchor="end" dominant-baseline="middle">R$ 0</text>

      {#each months as month, i (month.key)}
        <path
          class={nets[i] >= 0 ? 'up' : 'down'}
          class:dim={active != null && active !== i}
          d={bar(pad.left + groupW * i + (groupW - barW) / 2, nets[i])}
        />
        <text class="axis" x={pad.left + groupW * (i + 0.5)} y={height - 6} text-anchor="middle">{month.label}</text>
        <rect
          class="hit"
          x={pad.left + groupW * i}
          y={pad.top}
          width={groupW}
          height={plotH}
          tabindex="0"
          role="button"
          aria-label="{month.longLabel}: {nets[i] >= 0 ? 'sobrou' : 'faltou'} {brl(Math.abs(nets[i]))}"
          onpointerenter={() => (active = i)}
          onpointerleave={() => (active = null)}
          onfocus={() => (active = i)}
          onblur={() => (active = null)}
        />
      {/each}
    </svg>

    {#if active != null}
      <div class="tooltip" style="left: {tipLeft}%" class:right={tipLeft > 60} class:left={tipLeft < 40}>
        <strong>{months[active].longLabel}</strong>
        <span><i class="swatch {nets[active] >= 0 ? 'up' : 'down'}"></i>{nets[active] >= 0 ? 'Sobrou' : 'Faltou'}
          <b>{brl(Math.abs(nets[active]))}</b></span
        >
      </div>
    {/if}
  </div>
</div>

<style>
  /* Azul quando sobra, laranja quando falta: as mesmas cores de entradas e saídas, validadas para daltonismo. */
  .net {
    --series-up: #2a78d6;
    --series-down: #eb6834;
  }
  @media (prefers-color-scheme: dark) {
    .net {
      --series-up: #3987e5;
      --series-down: #d95926;
    }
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
  .swatch.up,
  path.up {
    background: var(--series-up);
    fill: var(--series-up);
  }
  .swatch.down,
  path.down {
    background: var(--series-down);
    fill: var(--series-down);
  }
  path {
    transition: opacity 0.15s;
  }
  path.dim {
    opacity: 0.35;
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
  }
  .zero {
    stroke: var(--muted);
    stroke-width: 1;
  }
  .axis {
    fill: var(--muted);
    font-size: 11px;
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
</style>
