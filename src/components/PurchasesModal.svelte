<script lang="ts">
  // Compras por trás de um número dos Insights.
  import Icon from './Icon.svelte';
  import Modal from './Modal.svelte';
  import { formatDate } from '../lib/dates';
  import { categoryIcon } from '../lib/icons';
  import { brl } from '../lib/money';
  import { privacy } from '../lib/privacy.svelte';
  import type { SyncRecord } from '../lib/records';

  interface Props {
    title: string;
    sections: { label: string; entries: SyncRecord<'cashEntry'>[] }[];
    onclose: () => void;
  }

  let { title, sections, onclose }: Props = $props();
  const total = (entries: SyncRecord<'cashEntry'>[]) => entries.reduce((sum, e) => sum + e.data.amountCents, 0);
</script>

<Modal {title} {onclose}>
  {#each sections as section (section.label)}
    <section>
      <div class="head">
        <h3 class="section-label">{section.label}</h3>
        <strong class="number">{privacy.mask(brl(total(section.entries)))}</strong>
      </div>
      {#if section.entries.length === 0}
        <p class="hint">Nenhuma compra.</p>
      {:else}
        <ul class="list">
          {#each section.entries as entry (entry.id)}
            <li>
              <Icon name={categoryIcon[entry.data.category] ?? 'circle'} size="16px" />
              <div class="grow">
                <div class="truncate">{entry.data.title}</div>
                <small class="hint">{formatDate(entry.data.date)}</small>
              </div>
              <span class="number">{privacy.mask(brl(entry.data.amountCents))}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/each}
</Modal>

<style>
  section + section {
    margin-top: 20px;
  }
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }
  .head h3 {
    margin: 0;
  }
  .grow {
    min-width: 0;
  }
  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
