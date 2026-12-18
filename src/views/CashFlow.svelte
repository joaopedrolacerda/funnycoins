<script lang="ts">
  // Entradas e saídas de dinheiro.
  import Icon from '../components/Icon.svelte';
  import CardsBalance from '../components/CardsBalance.svelte';
  import { app } from '../lib/app.svelte';
  import { filterEntries, type KindFilter } from '../lib/cashFlowFilter';
  import type { Snapshot } from '../lib/game';
  import { catalog } from '../lib/game';
  import { brl } from '../lib/money';
  import { formatDate } from '../lib/dates';
  import { categoryIcon } from '../lib/icons';
  import { nextLimit, PAGE_SIZE, whenVisible } from '../lib/paging';
  import { privacy } from '../lib/privacy.svelte';
  import { toast } from '../lib/toast.svelte';

  let { snapshot, ongain, onexpense }: { snapshot: Snapshot; ongain: () => void; onexpense: () => void } = $props();

  let query = $state('');
  let kind = $state<KindFilter>('all');

  const categoryTitle = (id: string) => catalog().categories.find((item) => item.id === id)?.title ?? id;

  const allEntries = $derived(app.store.active('cashEntry').toSorted((a, b) => b.data.date - a.data.date));
  const entries = $derived(filterEntries(allEntries, query, kind, categoryTitle));

  // Mostra uma página e carrega mais ao chegar perto do fim da lista.
  let limit = $state(PAGE_SIZE);
  const visible = $derived(entries.slice(0, limit));
  const more = () => (limit = nextLimit(limit, entries.length));

  function removeEntry(id: string, title: string) {
    app.store.softDelete(id);
    toast.show(`"${title}" apagado.`, {
      actionLabel: 'Desfazer',
      onAction: () => app.store.restore(id),
    });
  }
</script>

<div class="page">
  <div class="toolbar">
    <button type="button" class="green-button" onclick={ongain}><Icon name="arrowDown" /> Novo ganho</button>
    <button type="button" class="secondary" onclick={onexpense}><Icon name="arrowUp" /> Novo gasto</button>
  </div>

  <section class="card">
    <h3>Este mês</h3>
    <div class="row"><span>Entradas</span><span class="income number">{privacy.mask(brl(snapshot.monthIncomeCents))}</span></div>
    <div class="row"><span>Saídas</span><span class="expense number">{privacy.mask(brl(snapshot.monthExpenseCents))}</span></div>
    <div class="row"><span>Resultado</span><strong class="number">{privacy.mask(brl(snapshot.monthIncomeCents - snapshot.monthExpenseCents))}</strong></div>
    <div class="row"><span>Saldo livre</span><span class="number">{privacy.mask(brl(snapshot.freeBalanceCents))}</span></div>
  </section>

  <CardsBalance />

  <section class="card">
    <div class="list-header">
      <h3>Lançamentos</h3>
      {#if allEntries.length > 0}
        <div class="chips" role="group" aria-label="Filtrar por tipo">
          <button type="button" class="chip small" class:selected={kind === 'all'} onclick={() => (kind = 'all')}>Todos</button>
          <button type="button" class="chip small" class:selected={kind === 'income'} onclick={() => (kind = 'income')}>Entradas</button>
          <button type="button" class="chip small" class:selected={kind === 'expense'} onclick={() => (kind = 'expense')}>Saídas</button>
        </div>
      {/if}
    </div>

    {#if allEntries.length > 0}
      <div class="search-box">
        <span class="search-icon"><Icon name="search" size="16px" /></span>
        <input
          type="search"
          bind:value={query}
          placeholder="Buscar por título ou categoria…"
          aria-label="Buscar lançamentos"
        />
      </div>
    {/if}

    {#if allEntries.length === 0}
      <p class="hint">Nenhum lançamento ainda. Registre um ganho ou um gasto.</p>
    {:else if entries.length === 0}
      <p class="hint">Nenhum lançamento encontrado para este filtro.</p>
    {/if}
    <ul class="list">
      {#each visible as entry (entry.id)}
        <li>
          <span class="icon"><Icon name={categoryIcon[entry.data.category] ?? 'circle'} /></span>
          <div class="grow">
            <div>{entry.data.title}</div>
            <small class="hint">{categoryTitle(entry.data.category)} • {formatDate(entry.data.date)}</small>
          </div>
          <span class="number" class:income={entry.data.kind === 'income'}>
            {privacy.mask(brl(entry.data.kind === 'income' ? entry.data.amountCents : -entry.data.amountCents))}
          </span>
          <button
            type="button"
            class="icon-button"
            aria-label="Apagar {entry.data.title}"
            onclick={() => removeEntry(entry.id, entry.data.title)}
          >
            <Icon name="trash" />
          </button>
        </li>
      {/each}
    </ul>
    {#if visible.length < entries.length}
      {#key limit}
        <div class="more" use:whenVisible={more}>
          <button type="button" class="secondary small" onclick={more}>Mostrar mais</button>
          <small class="hint">{visible.length} de {entries.length} lançamentos</small>
        </div>
      {/key}
    {:else if entries.length > PAGE_SIZE}
      <p class="hint end">Todos os {entries.length} lançamentos.</p>
    {/if}
  </section>
</div>

<style>
  .list-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .list-header h3 {
    margin: 0;
  }
  .chips {
    display: flex;
    gap: 6px;
  }
  .search-box {
    position: relative;
    margin-bottom: 12px;
  }
  .search-icon {
    position: absolute;
    left: 11px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--muted);
    display: inline-flex;
    pointer-events: none;
  }
  .search-box input {
    padding-left: 34px;
  }
  .more {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding-top: 12px;
  }
  .end {
    text-align: center;
    margin: 12px 0 0;
  }
</style>
