<script lang="ts">
  // O mês em uma frase e as mudanças que explicam a diferença para o mês anterior.
  import Icon from './Icon.svelte';
  import { monthName } from '../lib/insights';
  import { brl } from '../lib/money';
  import type { MonthChange, MonthReview } from '../lib/monthReview';
  import { privacy } from '../lib/privacy.svelte';

  interface Props {
    review: MonthReview;
    categoryTitle: (id: string) => string;
    onopen: (change: MonthChange) => void;
  }

  let { review, categoryTitle, onopen }: Props = $props();

  const money = (cents: number) => privacy.mask(brl(Math.abs(cents)));
  const until = $derived(review.isCurrent ? `, até o dia ${review.day}` : '');
</script>

<section class="card">
  {#if review.current.length === 0}
    <h2>Nada registrado em {monthName(review.month)}{review.isCurrent ? ' ainda' : ''}</h2>
  {:else}
    <h2>
      {review.netCents >= 0 ? 'Sobraram' : 'Faltaram'}
      <span class="number">{money(review.netCents)}</span>{review.isCurrent ? ' até agora' : ''}
    </h2>
  {/if}

  {#if !review.hasPrevious}
    <p class="hint">Sem lançamentos em {monthName(review.previousMonth)} para comparar.</p>
  {:else if review.current.length > 0}
    <p class="compare">
      {#if review.expenseDiffCents === 0}
        Você gastou o mesmo que em {monthName(review.previousMonth)}{until}.
      {:else}
        Você gastou <strong class="number">{money(review.expenseDiffCents)}</strong>
        {review.expenseDiffCents > 0 ? 'a mais' : 'a menos'} que em {monthName(review.previousMonth)}{until}.
      {/if}
    </p>

    <h3 class="section-label">O que mudou</h3>
    {#if review.changes.length === 0}
      <p class="hint">Tudo dentro do normal: nenhum gasto mudou muito.</p>
    {:else}
      <ul>
        {#each review.changes as change (change.kind + change.id)}
          <li>
            <button type="button" onclick={() => onopen(change)}>
              {#if change.kind === 'category'}
                <span class="mark" class:up={change.diffCents > 0} class:down={change.diffCents < 0}>
                  <Icon name={change.diffCents > 0 ? 'arrowUp' : 'arrowDown'} size="16px" />
                </span>
                <span class="text">
                  <span class="name">{categoryTitle(change.id)}</span>
                  {#if change.place}
                    <small class="hint">{change.diffCents > 0 ? 'Maior alta' : 'Maior queda'}: {change.place}</small>
                  {/if}
                </span>
                <strong class="number">{change.diffCents > 0 ? '+' : '−'}{money(change.diffCents)}</strong>
              {:else}
                <span class="mark"><Icon name="receipt" size="16px" /></span>
                <span class="text">
                  <span class="name">{change.name}</span>
                  <small class="hint">Nova conta mensal</small>
                </span>
                <strong class="number">{money(change.amountCents)}</strong>
              {/if}
              <Icon name="chevronRight" size="16px" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  h2 {
    margin: 0;
    font-size: 1.5rem;
    line-height: 1.25;
  }
  p {
    margin: 6px 0 0;
  }
  h3 {
    margin: 20px 0 6px;
  }
  ul {
    list-style: none;
    margin: 0 -10px;
    padding: 0;
  }
  li button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px;
    background: none;
    color: var(--text);
    font-weight: 500;
    text-align: left;
  }
  li button:hover {
    background: var(--surface-3);
  }
  .mark {
    display: inline-flex;
    color: var(--muted);
  }
  .mark.up {
    color: var(--series-out);
  }
  .mark.down {
    color: var(--series-in);
  }
  .text {
    flex: 1;
    min-width: 0;
    display: grid;
  }
  .name,
  .text small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
