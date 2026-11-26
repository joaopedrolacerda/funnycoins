<script lang="ts">
  // Gastos do mês por categoria: barras horizontais com o nome e o valor escritos ao lado.
  import Icon from './Icon.svelte';
  import { brl, pct } from '../lib/money';
  import type { CategorySlice } from '../lib/charts';
  import { categoryIcon } from '../lib/icons';

  let { slices, title }: { slices: CategorySlice[]; title: (id: string) => string } = $props();

  const max = $derived(Math.max(1, ...slices.map((slice) => slice.cents)));
  const total = $derived(slices.reduce((sum, slice) => sum + slice.cents, 0));
</script>

<ul class="category-chart" aria-label="Gastos do mês por categoria">
  {#each slices as slice (slice.id)}
    <li title="{title(slice.id)}: {brl(slice.cents)} ({pct(slice.cents / total)} dos gastos)">
      <span class="name"><Icon name={categoryIcon[slice.id] ?? 'circle'} /> {title(slice.id)}</span>
      <span class="value">{brl(slice.cents)}</span>
      <span class="track" aria-hidden="true"><span class="fill" style="width: {(slice.cents / max) * 100}%"></span></span>
    </li>
  {/each}
</ul>

<style>
  /* Mesmo laranja das "Saídas" no gráfico do mês: a mesma coisa (gastos) tem sempre a mesma cor. */
  .category-chart {
    --series-expense: #eb6834;
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  @media (prefers-color-scheme: dark) {
    .category-chart {
      --series-expense: #d95926;
    }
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
</style>
