<script lang="ts">
  // Gráfico de rosca de Ativos (Saldo em contas vs. Reserva & Investimentos) e Patrimônio Líquido.
  import Icon from './Icon.svelte';
  import { brl, pct } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';

  interface Props {
    bankCents: number;
    reserveCents: number;
    investedCents: number;
    invoicesCents: number;
  }

  let { bankCents, reserveCents, investedCents, invoicesCents }: Props = $props();

  const investedAndReserveCents = $derived(Math.max(0, reserveCents + investedCents));
  const safeBankCents = $derived(Math.max(0, bankCents));
  const totalAssets = $derived(safeBankCents + investedAndReserveCents);
  const netWorth = $derived(totalAssets - invoicesCents);

  const bankShare = $derived(totalAssets > 0 ? safeBankCents / totalAssets : 0);
  const reserveShare = $derived(totalAssets > 0 ? investedAndReserveCents / totalAssets : 0);

  const r = 48;
  const circumference = 2 * Math.PI * r;
  const bankDash = $derived(bankShare * circumference);
  const reserveDash = $derived(reserveShare * circumference);
</script>

<section class="card assets-donut">
  <h3 class="section-label"><Icon name="pieChart" size="14px" /> Ativos e Patrimônio</h3>

  <div class="layout">
    <div class="ring-wrap">
      <svg viewBox="0 0 120 120" width="136" height="136" role="img" aria-label="Distribuição de ativos">
        <circle class="track" cx="60" cy="60" {r} />
        {#if totalAssets > 0}
          <circle
            class="seg-reserve"
            cx="60"
            cy="60"
            {r}
            stroke-dasharray="{reserveDash} {circumference}"
            stroke-dashoffset="0"
          />
          <circle
            class="seg-bank"
            cx="60"
            cy="60"
            {r}
            stroke-dasharray="{bankDash} {circumference}"
            stroke-dashoffset={-reserveDash}
          />
        {/if}
      </svg>
      <div class="ring-center">
        <small>Total</small>
        <strong class="number">{privacy.mask(brl(totalAssets))}</strong>
      </div>
    </div>

    <div class="details">
      <div class="item">
        <span class="dot bank" aria-hidden="true"></span>
        <div class="grow">
          <div>Saldo em contas</div>
          <small class="hint">{totalAssets > 0 ? pct(bankShare) : '0%'}</small>
        </div>
        <strong class="number">{privacy.mask(brl(safeBankCents))}</strong>
      </div>

      <div class="item">
        <span class="dot reserve" aria-hidden="true"></span>
        <div class="grow">
          <div>Reserva & Investimentos</div>
          <small class="hint">{totalAssets > 0 ? pct(reserveShare) : '0%'}</small>
        </div>
        <strong class="number">{privacy.mask(brl(investedAndReserveCents))}</strong>
      </div>

      <div class="net-box">
        <small class="hint">Patrimônio líquido</small>
        <strong class="number" class:expense={netWorth < 0}>{privacy.mask(brl(netWorth))}</strong>
        {#if invoicesCents > 0}
          <small class="hint">
            Ativos menos o que está em aberto nos cartões ({privacy.mask(brl(invoicesCents))}).
          </small>
        {:else}
          <small class="hint">Soma de contas, reserva de emergência e investimentos.</small>
        {/if}
      </div>
    </div>
  </div>
</section>

<style>
  .assets-donut {
    display: grid;
    gap: 14px;
    align-content: start;
  }
  .assets-donut h3 {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .layout {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 20px;
  }
  .ring-wrap {
    position: relative;
    width: 136px;
    height: 136px;
    margin: 0 auto;
    flex-shrink: 0;
  }
  svg {
    transform: rotate(-90deg);
  }
  circle {
    fill: none;
    stroke-width: 16;
  }
  .track {
    stroke: var(--track);
  }
  .seg-reserve {
    stroke: var(--accent);
  }
  .seg-bank {
    stroke: var(--series-in);
  }
  .ring-center {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    pointer-events: none;
  }
  .ring-center small {
    color: var(--muted);
    font-size: 0.72rem;
  }
  .ring-center strong {
    font-size: 0.92rem;
  }
  .details {
    flex: 1;
    min-width: 210px;
    display: grid;
    gap: 12px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 99px;
    flex-shrink: 0;
  }
  .dot.bank {
    background: var(--series-in);
  }
  .dot.reserve {
    background: var(--accent);
  }
  .net-box {
    display: grid;
    gap: 3px;
    padding: 12px 14px;
    border-radius: 14px;
    background: var(--surface-3);
    border: 1px solid var(--border);
  }
  .net-box strong {
    font-size: 1.25rem;
  }
</style>
