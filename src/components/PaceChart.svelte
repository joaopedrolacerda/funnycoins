<script lang="ts">
  // Ritmo dos gastos: acumulado dia a dia neste mês contra o mês passado, com linha-guia ao passar o mouse.
  import { brl } from '../lib/money';
  import { compactBrl, niceMax, previousSameDay, type MonthPace } from '../lib/charts';
  import { privacy } from '../lib/privacy.svelte';

  let { pace }: { pace: MonthPace } = $props();

  let width = $state(340);
  const height = 170;
  const pad = { top: 10, right: 12, bottom: 22, left: 56 };
  const plotW = $derived(Math.max(width - pad.left - pad.right, 60));
  const plotH = height - pad.top - pad.bottom;

  const days = $derived(Math.max(pace.daysInMonth, pace.previous.length, 2));
  const top = $derived(niceMax(Math.max(pace.current.at(-1) ?? 0, pace.previous.at(-1) ?? 0)));
  const x = (day: number) => pad.left + ((day - 1) / (days - 1)) * plotW;
  const y = (cents: number) => pad.top + plotH - (cents / top) * plotH;
  const line = (values: number[]) => values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i + 1)},${y(v)}`).join('');

  const spent = $derived(pace.current.at(-1) ?? 0);
  const before = $derived(previousSameDay(pace));
  const diff = $derived(spent - before);
  const xTicks = $derived([1, 10, 20, days]);

  let hover = $state<number | null>(null);
  function move(event: PointerEvent) {
    const box = (event.currentTarget as SVGElement).getBoundingClientRect();
    const day = Math.round(((event.clientX - box.left - pad.left) / plotW) * (days - 1)) + 1;
    hover = Math.min(Math.max(day, 1), days);
  }
  const tipLeft = $derived(hover == null ? 0 : (x(hover) / width) * 100);
</script>

<div class="pace">
  <p class="summary">
    <strong>{privacy.mask(brl(spent))}</strong> gastos até hoje.
    {#if pace.previous.length > 0}
      {#if diff > 0}
        <span>{privacy.mask(brl(diff))} a mais que em {pace.previousName} no mesmo dia.</span>
      {:else if diff < 0}
        <span>{privacy.mask(brl(-diff))} a menos que em {pace.previousName} no mesmo dia.</span>
      {:else}
        <span>Igual a {pace.previousName} no mesmo dia.</span>
      {/if}
    {/if}
  </p>

  <div class="legend" aria-hidden="true">
    <span><i class="key current"></i>Este mês</span>
    <span><i class="key previous"></i>{pace.previousName}</span>
  </div>

  <div class="plot" bind:clientWidth={width}>
    <svg
      {width}
      {height}
      viewBox="0 0 {width} {height}"
      role="img"
      aria-label="Gasto acumulado: {brl(spent)} até o dia {pace.today}, contra {brl(before)} em {pace.previousName} no mesmo dia"
      onpointermove={move}
      onpointerleave={() => (hover = null)}
    >
      {#each [0, top / 2, top] as tick (tick)}
        <line class="grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
        <text class="axis" x={pad.left - 6} y={y(tick)} text-anchor="end" dominant-baseline="middle">{compactBrl(tick)}</text>
      {/each}
      {#each xTicks as tick (tick)}
        <text class="axis" x={x(tick)} y={height - 6} text-anchor="middle">{tick}</text>
      {/each}

      <path class="line previous" d={line(pace.previous)} />
      <path class="line current" d={line(pace.current)} />
      {#if pace.current.length > 0}
        <circle class="dot current" cx={x(pace.today)} cy={y(spent)} r="4.5" />
      {/if}

      {#if hover != null}
        <line class="crosshair" x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} />
        {#if pace.previous[hover - 1] != null}
          <circle class="dot previous" cx={x(hover)} cy={y(pace.previous[hover - 1])} r="4" />
        {/if}
        {#if pace.current[hover - 1] != null}
          <circle class="dot current" cx={x(hover)} cy={y(pace.current[hover - 1])} r="4" />
        {/if}
      {/if}
    </svg>

    {#if hover != null}
      <div class="tooltip" style="left: {tipLeft}%" class:right={tipLeft > 60} class:left={tipLeft < 40}>
        <strong>Até o dia {hover}</strong>
        {#if pace.current[hover - 1] != null}
          <span><i class="key current"></i>Este mês <b>{privacy.mask(brl(pace.current[hover - 1]))}</b></span>
        {/if}
        {#if pace.previous[hover - 1] != null}
          <span><i class="key previous"></i>{pace.previousName} <b>{privacy.mask(brl(pace.previous[hover - 1]))}</b></span>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  /* "Este mês" no laranja das saídas (são gastos); o mês passado é só referência, em cinza tracejado. */
  .pace {
    --series-current: var(--series-out);
    --series-previous: var(--muted);
  }
  .summary {
    margin: 0 0 8px;
    font-size: 0.9rem;
  }
  .summary span {
    color: var(--muted);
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
  .key {
    display: inline-block;
    width: 14px;
    height: 0;
    border-top: 2px solid var(--series-current);
  }
  .key.previous {
    border-top: 2px dashed var(--series-previous);
  }
  .plot {
    position: relative;
  }
  svg {
    display: block;
    overflow: visible;
    touch-action: pan-y;
  }
  .grid {
    stroke: var(--border);
  }
  .axis {
    fill: var(--muted);
    font-size: 11px;
  }
  .line {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .line.current {
    stroke: var(--series-current);
  }
  .line.previous {
    stroke: var(--series-previous);
    stroke-dasharray: 4 4;
  }
  .dot {
    stroke: var(--surface);
    stroke-width: 2;
  }
  .dot.current {
    fill: var(--series-current);
  }
  .dot.previous {
    fill: var(--series-previous);
  }
  .crosshair {
    stroke: var(--muted);
    stroke-width: 1;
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
    text-transform: none;
  }
  .tooltip.right {
    translate: calc(-100% - 12px) 0;
  }
  .tooltip.left {
    translate: 12px 0;
  }
  .tooltip b {
    margin-left: auto;
    padding-left: 8px;
  }
</style>
