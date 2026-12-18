<script lang="ts">
  // Entradas e saídas de dinheiro com navegador por mês e agrupamento por dia.
  import Icon from '../components/Icon.svelte';
  import { app } from '../lib/app.svelte';
  import { filterEntries, type KindFilter } from '../lib/cashFlowFilter';
  import type { Snapshot } from '../lib/game';
  import { catalog } from '../lib/game';
  import { brl } from '../lib/money';
  import { monthKey } from '../lib/dates';
  import { categoryIcon } from '../lib/icons';
  import { formatMonthTitle, groupEntriesByDay, monthTotals, shiftMonth } from '../lib/insights';
  import { nextLimit, PAGE_SIZE, whenVisible } from '../lib/paging';
  import { privacy } from '../lib/privacy.svelte';
  import { toast } from '../lib/toast.svelte';

  let { snapshot, ongain, onexpense }: { snapshot: Snapshot; ongain: () => void; onexpense: () => void } = $props();

  let query = $state('');
  let kind = $state<KindFilter>('all');
  let selectedMonth = $state(monthKey(Date.now()));
  let allMonths = $state(false);

  const categoryTitle = (id: string) => catalog().categories.find((item) => item.id === id)?.title ?? id;

  const allEntries = $derived(app.store.active('cashEntry').toSorted((a, b) => b.data.date - a.data.date));
  const scopedEntries = $derived(
    allMonths || query.trim().length > 0
      ? allEntries
      : allEntries.filter((entry) => monthKey(entry.data.date) === selectedMonth),
  );
  const entries = $derived(filterEntries(scopedEntries, query, kind, categoryTitle));
  const totals = $derived(monthTotals(entries));

  // Mostra uma página e carrega mais ao chegar perto do fim da lista.
  let limit = $state(PAGE_SIZE);
  const visible = $derived(entries.slice(0, limit));
  const dayGroups = $derived(groupEntriesByDay(visible));
  const more = () => (limit = nextLimit(limit, entries.length));

  function changeMonth(delta: number) {
    allMonths = false;
    selectedMonth = shiftMonth(selectedMonth, delta);
    limit = PAGE_SIZE;
  }

  function toggleAllMonths() {
    allMonths = !allMonths;
    limit = PAGE_SIZE;
  }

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
    <h3 class="section-label">Este mês</h3>
    <div class="row"><span>Entradas</span><span class="income number">{privacy.mask(brl(snapshot.monthIncomeCents))}</span></div>
    <div class="row"><span>Saídas</span><span class="expense number">{privacy.mask(brl(snapshot.monthExpenseCents))}</span></div>
    <div class="row"><span>Resultado</span><strong class="number">{privacy.mask(brl(snapshot.monthIncomeCents - snapshot.monthExpenseCents))}</strong></div>
    <div class="row"><span>Saldo livre</span><span class="number">{privacy.mask(brl(snapshot.freeBalanceCents))}</span></div>
  </section>

  <section class="card">
    <div class="month-bar">
      <div class="month-nav">
        <button
          type="button"
          class="icon-button"
          aria-label="Mês anterior"
          onclick={() => changeMonth(-1)}
        >
          <Icon name="chevronLeft" size="18px" />
        </button>
        <strong class="month-title">
          {allMonths || query.trim().length > 0 ? 'Todos os meses' : formatMonthTitle(selectedMonth)}
        </strong>
        <button
          type="button"
          class="icon-button"
          aria-label="Próximo mês"
          onclick={() => changeMonth(1)}
        >
          <Icon name="chevronRight" size="18px" />
        </button>
        {#if query.trim().length === 0}
          <button
            type="button"
            class="chip small"
            class:selected={allMonths}
            onclick={toggleAllMonths}
          >
            Todos os meses
          </button>
        {/if}
      </div>

      {#if entries.length > 0}
        <div class="month-totals">
          <span class="income number">+{privacy.mask(brl(totals.incomeCents))}</span>
          <span class="expense number">-{privacy.mask(brl(totals.expenseCents))}</span>
        </div>
      {/if}
    </div>

    <div class="list-header">
      <div class="search-box">
        <span class="search-icon"><Icon name="search" size="16px" /></span>
        <input
          type="search"
          bind:value={query}
          placeholder="Buscar por título ou categoria…"
          aria-label="Buscar lançamentos"
        />
      </div>
      {#if allEntries.length > 0}
        <div class="chips" role="group" aria-label="Filtrar por tipo">
          <button type="button" class="chip small" class:selected={kind === 'all'} onclick={() => (kind = 'all')}>Todos</button>
          <button type="button" class="chip small" class:selected={kind === 'income'} onclick={() => (kind = 'income')}>Entradas</button>
          <button type="button" class="chip small" class:selected={kind === 'expense'} onclick={() => (kind = 'expense')}>Saídas</button>
        </div>
      {/if}
    </div>

    {#if allEntries.length === 0}
      <p class="hint">Nenhum lançamento ainda. Registre um ganho ou um gasto.</p>
    {:else if entries.length === 0}
      <p class="hint">Nenhum lançamento encontrado para este período ou filtro.</p>
    {:else}
      <div class="day-groups">
        {#each dayGroups as group (group.dayKey)}
          <div class="day-group">
            <div class="day-head">
              <strong>{group.dayNumber}</strong>
              <span class="hint">{group.weekday}</span>
            </div>
            <ul class="list">
              {#each group.entries as entry (entry.id)}
                <li>
                  <span class="cat-badge" class:income-badge={entry.data.kind === 'income'}>
                    <Icon name={categoryIcon[entry.data.category] ?? 'circle'} size="16px" />
                  </span>
                  <div class="grow">
                    <div class="truncate">{entry.data.title}</div>
                    <small class="hint">{categoryTitle(entry.data.category)}</small>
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
          </div>
        {/each}
      </div>
    {/if}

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
  .month-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 12px;
  }
  .month-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .month-title {
    font-size: 1rem;
    min-width: 130px;
    text-align: center;
  }
  .month-totals {
    display: flex;
    gap: 12px;
    font-size: 0.9rem;
    font-weight: 700;
  }
  .list-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
  }
  .chips {
    display: flex;
    gap: 6px;
  }
  .search-box {
    position: relative;
    flex: 1;
    min-width: 200px;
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
  .day-groups {
    display: grid;
    gap: 14px;
  }
  .day-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--border);
  }
  .day-head strong {
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
  }
  .day-head .hint {
    margin: 0;
    font-size: 0.82rem;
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
  .cat-badge.income-badge {
    color: var(--green-text);
    background: color-mix(in srgb, var(--green) 14%, transparent);
    border-color: color-mix(in srgb, var(--green) 30%, transparent);
  }
  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
