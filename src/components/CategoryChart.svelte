<script lang="ts">
  // Gastos do mês por categoria: barras horizontais, variação vs mês passado e privacidade.
  import Icon from './Icon.svelte';
  import { brl, pct } from '../lib/money';
  import type { CategorySlice } from '../lib/charts';
  import { categoryIcon } from '../lib/icons';
  import { privacy } from '../lib/privacy.svelte';

  type SliceWithDiff = CategorySlice & { diffPct?: number | null };

  let { slices, title }: { slices: SliceWithDiff[]; title: (id: string) => string } = $props();

  const max = $derived(Math.max(1, ...slices.map((slice) => slice.cents)));
  const total = $derived(slices.reduce((sum, slice) => sum + slice.cents, 0));
  const hasDiff = $derived(slices.some((slice) => slice.diffPct != null));
</script>

<ul class="category-chart" aria-label="Gastos do mês por categoria">
  {#each slices as slice (slice.id)}
    <li title="{title(slice.id)}: {privacy.mask(brl(slice.cents))} ({pct(slice.cents / total)} dos gastos)">
      <span class="name"><Icon name={categoryIcon[slice.id] ?? 'circle'} /> {title(slice.id)}</span>
      <span class="right">
        {#if slice.diffPct != null && slice.diffPct !== 0}
          <span class="diff" class:up={slice.diffPct > 0} class:down={slice.diffPct < 0}>
            {slice.diffPct > 0 ? `+${slice.diffPct}%` : `${slice.diffPct}%`}
          </span>
        {/if}
        <span class="value">{privacy.mask(brl(slice.cents))}</span>
      </span>
      <span class="track" aria-hidden="true"><span class="fill" style="width: {(slice.cents / max) * 100}%"></span></span>
    </li>
  {/each}
</ul>

{#if hasDiff}
  <p class="hint note">Variação comparada ao mesmo período do mês passado.</p>
{/if}

<style>
  /* Mesmo laranja das "Saídas" no gráfico do mês: a mesma coisa (gastos) tem sempre a mesma cor. */
  .category-chart {
    --series-expense: var(--series-out);
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 4px 8px;
    align-items: center;
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: 0.9rem;
  }
  .right {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .diff {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 2px 6px;
    border-radius: 99px;
    font-variant-numeric: tabular-nums;
  }
  .diff.up {
    background: color-mix(in srgb, var(--orange) 18%, transparent);
    color: var(--orange);
  }
  .diff.down {
    background: color-mix(in srgb, var(--blue) 18%, transparent);
    color: var(--blue);
  }
  .value {
    font-size: 0.9rem;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .track {
    grid-column: 1 / -1;
    height: 8px;
    border-radius: 4px;
    background: var(--track);
    overflow: hidden;
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--series-expense);
  }
  .note {
    margin-top: 10px;
    font-size: 0.78rem;
  }
</style>
