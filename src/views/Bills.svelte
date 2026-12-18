<script lang="ts">
  // Contas fixas mensais com a situação do mês atual.
  import Icon from '../components/Icon.svelte';
  import Bar from '../components/Bar.svelte';
  import { app } from '../lib/app.svelte';
  import { addSuggestedBill, payBill } from '../lib/actions';
  import { suggestBills, type BillSuggestion, type MatchedBill } from '../lib/billSuggestions';
  import type { Snapshot } from '../lib/game';
  import { brl } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';
  import { toast } from '../lib/toast.svelte';

  let { snapshot, onadd }: { snapshot: Snapshot; onadd: () => void } = $props();
  let filter = $state<'all' | 'pending'>('all');

  // A situação vem das regras, na mesma ordem de `store.active('bill')`.
  const bills = $derived(
    app.store
      .active('bill')
      .map((bill, index) => ({ bill, status: snapshot.billStatus[index] ?? { isPaid: false, isOverdue: false } }))
      .toSorted((a, b) => a.bill.data.dueDay - b.bill.data.dueDay),
  );
  // Sugestões: pagamentos que se repetem todo mês nos lançamentos (os dos bancos, principalmente).
  const IGNORED_KEY = 'myapp.billIgnored';
  function readIgnored(): string[] {
    try {
      return JSON.parse(localStorage.getItem(IGNORED_KEY) ?? '[]');
    } catch {
      return [];
    }
  }
  let ignored = $state<string[]>(readIgnored());
  const suggestions = $derived(
    suggestBills(
      app.store.active('cashEntry').map((record) => record.data),
      app.store.active('bill').map((record) => record.data as MatchedBill),
      Date.now(),
      ignored,
    ),
  );

  function ignore(suggestion: BillSuggestion) {
    ignored = [...ignored, suggestion.key];
    try {
      localStorage.setItem(IGNORED_KEY, JSON.stringify(ignored));
    } catch {
      // Sem armazenamento: a sugestão volta ao recarregar.
    }
  }

  const monthTotal = $derived(bills.reduce((sum, { bill }) => sum + bill.data.amountCents, 0));
  const paidTotal = $derived(
    bills.filter(({ status }) => status.isPaid).reduce((sum, { bill }) => sum + bill.data.amountCents, 0),
  );
  const pendingCount = $derived(bills.filter(({ status }) => !status.isPaid).length);
  const overdueCount = $derived(bills.filter(({ status }) => status.isOverdue).length);
  const visibleBills = $derived(filter === 'pending' ? bills.filter(({ status }) => !status.isPaid) : bills);

  function markPaid(id: string, name: string) {
    payBill(app.store, id);
    toast.show(`"${name}" marcada como paga.`);
  }

  function removeBill(id: string, name: string) {
    app.store.softDelete(id);
    toast.show(`"${name}" apagada.`, {
      actionLabel: 'Desfazer',
      onAction: () => app.store.restore(id),
    });
  }
</script>

<div class="page">
  <div class="toolbar">
    <button type="button" onclick={onadd}><Icon name="plus" /> Nova conta</button>
  </div>

  {#if bills.length > 0}
    <section class="card">
      <div class="row"><span>Total do mês</span><strong class="number">{privacy.mask(brl(monthTotal))}</strong></div>
      <div class="row"><span>Já pago</span><span class="number">{privacy.mask(brl(paidTotal))}</span></div>
      <div class="row">
        <span>Situação</span>
        <span class="hint">
          {pendingCount === 0
            ? 'Tudo pago neste mês'
            : `${pendingCount} ${pendingCount === 1 ? 'pendente' : 'pendentes'}${overdueCount > 0 ? ` (${overdueCount} ${overdueCount === 1 ? 'atrasada' : 'atrasadas'})` : ''}`}
        </span>
      </div>
      <Bar value={monthTotal > 0 ? paidTotal / monthTotal : 0} color="var(--green)" label="Contas pagas" />
    </section>
  {/if}

  {#if suggestions.length > 0}
    <section class="card suggestions">
      <h3><Icon name="sparkles" /> Encontrei nos seus lançamentos</h3>
      <p class="hint">
        Pagamentos que se repetem todo mês. Adicione os que são contas fixas: eles já entram com os meses pagos e se
        marcam sozinhos quando o pagamento chegar do banco.
      </p>
      <ul class="list">
        {#each suggestions as suggestion (suggestion.key)}
          <li>
            <div class="grow">
              <div>{suggestion.name}</div>
              <small class="hint">
                {privacy.mask(brl(suggestion.amountCents))} · até o dia {suggestion.dueDay} · {suggestion.paidMonths.length} meses seguidos
              </small>
            </div>
            <button type="button" class="small" onclick={() => addSuggestedBill(app.store, suggestion)}>Adicionar</button>
            <button type="button" class="small secondary" onclick={() => ignore(suggestion)}>Ignorar</button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="card">
    <div class="list-header">
      <h3>Contas fixas</h3>
      {#if bills.length > 0}
        <div class="chips" role="group" aria-label="Filtrar contas">
          <button type="button" class="chip small" class:selected={filter === 'all'} onclick={() => (filter = 'all')}>
            Todas ({bills.length})
          </button>
          <button
            type="button"
            class="chip small"
            class:selected={filter === 'pending'}
            onclick={() => (filter = 'pending')}
          >
            Pendentes ({pendingCount})
          </button>
        </div>
      {/if}
    </div>
    {#if bills.length === 0}
      <p class="hint">
        {suggestions.length > 0
          ? 'Adicione as sugestões acima ou cadastre aluguel, luz, internet e outras contas. Pagar em dia rende XP.'
          : 'Cadastre aluguel, luz, internet e outras contas. Pagar em dia rende XP.'}
      </p>
    {:else if visibleBills.length === 0}
      <p class="hint">Nenhuma conta pendente neste mês.</p>
    {/if}
    <ul class="list">
      {#each visibleBills as { bill, status } (bill.id)}
        <li>
          <div class="grow">
            <div>{bill.data.name}</div>
            <small class="hint number">{privacy.mask(brl(bill.data.amountCents))}</small>
          </div>
          {#if status.isPaid}
            <span class="income"><Icon name="checkCircle" /> Paga</span>
          {:else}
            <div class="due">
              <small class:expense={status.isOverdue} class:hint={!status.isOverdue}>
                {status.isOverdue ? 'Atrasada' : `Vence dia ${bill.data.dueDay}`}
              </small>
              <button type="button" class="small" onclick={() => markPaid(bill.id, bill.data.name)}>Pagar</button>
            </div>
          {/if}
          <button
            type="button"
            class="icon-button"
            aria-label="Apagar {bill.data.name}"
            onclick={() => removeBill(bill.id, bill.data.name)}
          >
            <Icon name="trash" />
          </button>
        </li>
      {/each}
    </ul>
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
  .suggestions li {
    gap: 8px;
  }
  .due {
    display: grid;
    justify-items: end;
    gap: 4px;
  }
</style>
