<script lang="ts">
  // Gráfico interativo de rosca + barras ranqueadas mostrando onde mais se gasta.
  import Icon from './Icon.svelte';
  import { categoryIcon } from '../lib/icons';
  import {
    topSpendingBreakdown,
    type SpendingGroupBy,
    type SpendingSlice,
    type SpendingWindowMonths,
  } from '../lib/insights';
  import { brl, pct } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';
  import type { CashEntryData } from '../lib/records';

  interface Props {
    entries: CashEntryData[];
    categoryTitle: (id: string) => string;
  }

  let { entries, categoryTitle }: Props = $props();

  let months = $state<SpendingWindowMonths>(3);
  let groupBy = $state<SpendingGroupBy>('merchant');
  let hoveredId = $state<string | null>(null);
  let pinnedId = $state<string | null>(null);

  const periodOptions: { value: SpendingWindowMonths; label: string; heading: string }[] = [
    { value: 1, label: 'Este mês', heading: 'Este mês' },
    { value: 3, label: '3 meses', heading: 'Últimos 3 meses' },
    { value: 6, label: '6 meses', heading: 'Últimos 6 meses' },
  ];

  const sliceColors = [
    'var(--slice-0)',
    'var(--slice-1)',
    'var(--slice-2)',
    'var(--slice-3)',
    'var(--slice-4)',
    'var(--slice-rest)',
  ];

  const now = Date.now();
  const breakdown = $derived(
    topSpendingBreakdown(entries, now, {
      months,
      groupBy,
      top: 6,
      categoryTitle,
    }),
  );

  const maxCents = $derived(Math.max(1, ...breakdown.items.map((item) => item.cents)));
  const activeId = $derived(hoveredId ?? pinnedId);
  const activeItem = $derived(breakdown.items.find((item) => item.id === activeId) ?? null);
  const periodHeading = $derived(periodOptions.find((p) => p.value === months)?.heading ?? 'Período');

  const r = 52;
  const circumference = 2 * Math.PI * r;

  function colorFor(item: SpendingSlice, index: number): string {
    if (item.isRest) return 'var(--slice-rest)';
    return sliceColors[index % (sliceColors.length - 1)];
  }

  const segments = $derived.by(() => {
    let offset = 0;
    return breakdown.items.map((item, index) => {
      const length = item.share * circumference;
      const seg = {
        item,
        color: colorFor(item, index),
        dash: length,
        offset,
      };
      offset += length;
      return seg;
    });
  });

  function setPeriod(next: SpendingWindowMonths) {
    months = next;
    hoveredId = null;
    pinnedId = null;
  }

  function setGroupBy(next: SpendingGroupBy) {
    groupBy = next;
    hoveredId = null;
    pinnedId = null;
  }

  function togglePin(id: string) {
    pinnedId = pinnedId === id ? null : id;
  }

  function handleSliceKeydown(event: KeyboardEvent, id: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      togglePin(id);
    }
  }
</script>

<section class="card top-spending">
  <header class="head">
    <h3 class="section-label">
      <Icon name="pieChart" size="14px" /> Onde você anda gastando mais
    </h3>

    <div class="controls">
      <div class="segmented" role="group" aria-label="Agrupar gastos">
        <button
          type="button"
          class:active={groupBy === 'merchant'}
          aria-pressed={groupBy === 'merchant'}
          onclick={() => setGroupBy('merchant')}
        >
          Por lugar
        </button>
        <button
          type="button"
          class:active={groupBy === 'category'}
          aria-pressed={groupBy === 'category'}
          onclick={() => setGroupBy('category')}
        >
          Por categoria
        </button>
      </div>

      <div class="periods" role="group" aria-label="Período">
        {#each periodOptions as opt (opt.value)}
          <button
            type="button"
            class="chip small"
            class:selected={months === opt.value}
            aria-pressed={months === opt.value}
            onclick={() => setPeriod(opt.value)}
          >
            {opt.label}
          </button>
        {/each}
      </div>
    </div>
  </header>

  {#if breakdown.items.length === 0}
    <p class="hint">Nenhum gasto registrado nesse período.</p>
  {:else}
    <div class="layout">
      <div class="ring-wrap">
        <svg viewBox="0 0 140 140" width="168" height="168" role="group" aria-label="Distribuição dos maiores gastos">
          <circle class="track" cx="70" cy="70" {r} />
          {#each segments as seg (seg.item.id)}
            {@const isActive = activeId === seg.item.id}
            {@const isDimmed = activeId !== null && !isActive}
            <circle
              class="seg"
              class:active={isActive}
              class:dimmed={isDimmed}
              cx="70"
              cy="70"
              {r}
              stroke={seg.color}
              stroke-dasharray="{seg.dash} {circumference}"
              stroke-dashoffset={-seg.offset}
              role="button"
              tabindex="0"
              aria-label="{seg.item.label}: {privacy.mask(brl(seg.item.cents))} ({pct(seg.item.share)})"
              aria-pressed={pinnedId === seg.item.id}
              onmouseenter={() => (hoveredId = seg.item.id)}
              onmouseleave={() => (hoveredId = null)}
              onclick={() => togglePin(seg.item.id)}
              onkeydown={(e) => handleSliceKeydown(e, seg.item.id)}
            />
          {/each}
        </svg>

        <div class="ring-center">
          {#if activeItem}
            <small class="center-label truncate">{activeItem.label}</small>
            <strong class="number">{privacy.mask(brl(activeItem.cents))}</strong>
            <small class="center-meta">{pct(activeItem.share)} · {activeItem.count}x</small>
          {:else}
            <small class="center-label">{periodHeading}</small>
            <strong class="number">{privacy.mask(brl(breakdown.totalCents))}</strong>
            <small class="center-meta">
              {breakdown.totalCount} {breakdown.totalCount === 1 ? 'gasto' : 'gastos'}
            </small>
          {/if}
        </div>
      </div>

      <ul class="ranking" aria-label="Ranking dos maiores gastos">
        {#each breakdown.items as item, index (item.id)}
          {@const color = colorFor(item, index)}
          {@const isActive = activeId === item.id}
          {@const isDimmed = activeId !== null && !isActive}
          <li>
            <button
              type="button"
              class="row"
              class:active={isActive}
              class:dimmed={isDimmed}
              aria-pressed={pinnedId === item.id}
              onmouseenter={() => (hoveredId = item.id)}
              onmouseleave={() => (hoveredId = null)}
              onclick={() => togglePin(item.id)}
            >
              <span class="dot" style="background: {color}" aria-hidden="true"></span>
              <span class="icon-wrap" aria-hidden="true">
                <Icon name={categoryIcon[item.category] ?? 'circle'} size="14px" />
              </span>
              <span class="meta">
                <span class="label truncate">{item.label}</span>
                <small class="hint">{item.count}x · {pct(item.share)}</small>
              </span>
              <strong class="number value">{privacy.mask(brl(item.cents))}</strong>
              <span class="bar-track" aria-hidden="true">
                <span class="bar-fill" style="width: {(item.cents / maxCents) * 100}%; background: {color}"></span>
              </span>
            </button>
          </li>
        {/each}
      </ul>
    </div>

    {#if months > 1 && breakdown.totalCents > 0}
      <p class="hint foot-note">
        Média mensal no período:
        <strong class="number">{privacy.mask(brl(Math.round(breakdown.totalCents / months)))}</strong>
      </p>
    {/if}
  {/if}
</section>

<style>
  /* Paleta daltônica (evita par vermelho + verde). */
  .top-spending {
    --slice-0: light-dark(#2a78d6, #4b96f3);
    --slice-1: light-dark(#eb6834, #f07b47);
    --slice-2: light-dark(#7c4dff, #9b7bff);
    --slice-3: light-dark(#0d9488, #2dd4bf);
    --slice-4: light-dark(#d97706, #fbbf24);
    --slice-rest: light-dark(#64748b, #94a3b8);
    display: grid;
    gap: 16px;
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .head h3.section-label {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .segmented {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: 99px;
    background: var(--surface-3);
    border: 1px solid var(--border);
  }
  .segmented button {
    padding: 5px 12px;
    border-radius: 99px;
    background: transparent;
    color: var(--muted);
    font-size: 0.8rem;
    font-weight: 600;
  }
  .segmented button.active {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px light-dark(rgb(15 23 42 / 0.08), rgb(0 0 0 / 0.35));
  }

  .periods {
    display: inline-flex;
    gap: 4px;
  }
  .periods .chip.small {
    padding: 5px 11px;
    font-size: 0.8rem;
    font-weight: 600;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(170px, 210px) 1fr;
    gap: 20px;
    align-items: center;
  }
  @media (max-width: 640px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }

  .ring-wrap {
    position: relative;
    width: 168px;
    height: 168px;
    margin: 0 auto;
  }
  svg {
    transform: rotate(-90deg);
    display: block;
  }
  circle {
    fill: none;
    stroke-width: 18;
  }
  .track {
    stroke: var(--track);
  }
  .seg {
    cursor: pointer;
    transition: opacity 0.16s ease, stroke-width 0.16s ease;
    outline: none;
  }
  .seg.active {
    stroke-width: 22;
  }
  .seg.dimmed {
    opacity: 0.35;
  }
  .seg:focus-visible {
    stroke-width: 22;
  }

  .ring-center {
    position: absolute;
    inset: 24px;
    display: grid;
    place-content: center;
    text-align: center;
    gap: 2px;
    pointer-events: none;
  }
  .center-label {
    color: var(--muted);
    font-size: 0.7rem;
    max-width: 108px;
  }
  .ring-center strong {
    font-size: 0.96rem;
    line-height: 1.15;
  }
  .center-meta {
    color: var(--muted);
    font-size: 0.7rem;
    font-variant-numeric: tabular-nums;
  }

  .ranking {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .row {
    width: 100%;
    display: grid;
    grid-template-columns: auto auto 1fr auto;
    gap: 4px 8px;
    align-items: center;
    text-align: left;
    padding: 8px 10px;
    border-radius: 12px;
    background: transparent;
    color: var(--text);
    font-weight: 500;
    transition: background-color 0.14s ease, opacity 0.14s ease;
  }
  .row:hover,
  .row.active {
    background: var(--surface-3);
  }
  .row.dimmed {
    opacity: 0.45;
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 99px;
    flex-shrink: 0;
  }
  .icon-wrap {
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .meta {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 1px;
  }
  .label {
    font-size: 0.88rem;
    font-weight: 600;
  }
  .meta small {
    font-size: 0.73rem;
    font-variant-numeric: tabular-nums;
  }
  .value {
    font-size: 0.88rem;
    white-space: nowrap;
  }
  .bar-track {
    grid-column: 1 / -1;
    height: 6px;
    border-radius: 99px;
    background: var(--track);
    overflow: hidden;
    margin-top: 2px;
  }
  .bar-fill {
    display: block;
    height: 100%;
    border-radius: 99px;
    transition: width 0.25s ease;
  }

  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .foot-note {
    margin: 0;
    font-size: 0.8rem;
  }
</style>
