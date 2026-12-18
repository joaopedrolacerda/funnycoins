<script lang="ts">
  import Icon from './Icon.svelte';
  import { toast } from '../lib/toast.svelte';

  function triggerAction() {
    const item = toast.current;
    if (!item?.onAction) return;
    toast.dismiss();
    item.onAction();
  }
</script>

{#if toast.current}
  <div class="toast-wrap" role="status" aria-live="polite">
    <div class="toast">
      <span class="msg">{toast.current.message}</span>
      {#if toast.current.actionLabel && toast.current.onAction}
        <button type="button" class="action small" onclick={triggerAction}>
          <Icon name="undo" size="14px" />
          {toast.current.actionLabel}
        </button>
      {/if}
      <button type="button" class="icon-button" aria-label="Fechar aviso" onclick={() => toast.dismiss()}>
        <Icon name="close" size="14px" />
      </button>
    </div>
  </div>
{/if}

<style>
  .toast-wrap {
    position: fixed;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    z-index: 60;
    pointer-events: none;
    max-width: calc(100vw - 24px);
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: 99px;
    background: var(--text);
    color: var(--bg);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.25);
    font-size: 0.9rem;
    font-weight: 600;
  }
  .msg {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .action {
    background: var(--accent);
    color: white;
    padding: 5px 10px;
    border-radius: 99px;
  }
  .toast .icon-button {
    color: var(--bg);
    opacity: 0.75;
  }
  @media (max-width: 720px) {
    .toast-wrap {
      bottom: 84px;
    }
  }
</style>
