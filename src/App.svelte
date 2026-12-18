<script lang="ts">
  // Raiz do site: onboarding até existir um perfil, depois as 4 abas principais.
  import { app } from './lib/app.svelte';
  import PetHome from './views/PetHome.svelte';
  import Insights from './views/Insights.svelte';
  import Journey from './views/Journey.svelte';
  import Account from './views/Account.svelte';
  import ProfileForm from './forms/ProfileForm.svelte';
  import GainWizard from './forms/GainWizard.svelte';
  import EntryForm from './forms/EntryForm.svelte';
  import BillForm from './forms/BillForm.svelte';
  import ReserveForm from './forms/ReserveForm.svelte';
  import InvestmentForm from './forms/InvestmentForm.svelte';
  import Modal from './components/Modal.svelte';
  import Icon from './components/Icon.svelte';
  import Toast from './components/Toast.svelte';
  import type { IconName } from './lib/icons';
  import { privacy } from './lib/privacy.svelte';
  import { loadTheme, saveTheme, type Theme } from './lib/theme';

  type Tab = 'pet' | 'insights' | 'journey' | 'account';
  type Sheet = 'gain' | 'expense' | 'bill' | 'deposit' | 'withdraw' | 'investment' | 'profile' | null;

  let tab = $state<Tab>('pet');
  let sheet = $state<Sheet>(null);
  let theme = $state<Theme>(loadTheme(localStorage));

  const isDark = $derived(
    theme === 'dark' || (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches),
  );

  function toggleTheme() {
    const next: Theme = isDark ? 'light' : 'dark';
    theme = next;
    saveTheme(localStorage, document.documentElement, next);
  }

  const profile = $derived(app.store.profile?.data);
  const snapshot = $derived(app.snapshot);
  const close = () => (sheet = null);

  const tabs = $derived<{ id: Tab; icon: IconName; title: string; badge?: string | number }[]>([
    {
      id: 'pet',
      icon: 'paw',
      title: profile?.petName ?? 'Bichinho',
      // Avisa na aba quando o bichinho precisa de cuidado.
      badge: snapshot?.petMood === 'hungry' || snapshot?.petMood === 'sick' ? '!' : undefined,
    },
    { id: 'insights', icon: 'pieChart', title: 'Insights', badge: snapshot?.pendingBills.length || undefined },
    { id: 'journey', icon: 'map', title: 'Jornada' },
    { id: 'account', icon: app.syncStatus === 'error' ? 'alert' : 'cloud', title: 'Conta' },
  ]);

  const currentTitle = $derived(tabs.find((item) => item.id === tab)?.title ?? 'funnycoins');
</script>

{#if !profile || !snapshot}
  <main class="onboarding">
    <h1>Comece sua jornada</h1>
    <p class="hint">Primeiro a reserva de emergência, depois os investimentos. Seu bichinho cresce junto.</p>
    <ProfileForm />
  </main>
{:else}
  <div class="shell">
    <header class="topbar">
      <div class="topbar-inner">
        <button type="button" class="brand" onclick={() => (tab = 'pet')}>
          <span class="brand-mark"><Icon name="paw" size="16px" /></span>
          <span class="brand-name">funnycoins</span>
        </button>

        <nav class="desktop-nav" aria-label="Abas">
          {#each tabs as item (item.id)}
            <button
              type="button"
              class="tab"
              class:active={tab === item.id}
              aria-current={tab === item.id ? 'page' : undefined}
              onclick={() => (tab = item.id)}
            >
              <span class="tab-icon"><Icon name={item.icon} size="16px" /></span>
              <span class="tab-title">{item.title}</span>
              {#if item.badge}<span class="tab-badge">{item.badge}</span>{/if}
            </button>
          {/each}
        </nav>

        <div class="top-actions">
          {#if app.syncStatus === 'error'}
            <button type="button" class="sync-pill error small" onclick={() => void app.syncNow()}>
              <Icon name="alert" size="14px" /> <span class="hide-sm">Erro ao sincronizar</span>
            </button>
          {:else if app.syncStatus === 'syncing'}
            <span class="sync-pill hint"><Icon name="refresh" size="14px" /> <span class="hide-sm">Sincronizando…</span></span>
          {/if}
          <button
            type="button"
            class="icon-button"
            onclick={() => privacy.toggle()}
            aria-label={privacy.hidden ? 'Mostrar valores' : 'Esconder valores'}
            title={privacy.hidden ? 'Mostrar valores' : 'Esconder valores'}
          >
            <Icon name={privacy.hidden ? 'eyeOff' : 'eye'} />
          </button>
          <button
            type="button"
            class="icon-button"
            onclick={toggleTheme}
            aria-label={isDark ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            title={isDark ? 'Tema claro' : 'Tema escuro'}
          >
            <Icon name={isDark ? 'sun' : 'moon'} />
          </button>
        </div>
      </div>
    </header>

    <main>
      <h1 class="mobile-title">{currentTitle}</h1>
      {#if tab === 'pet'}
        <PetHome
          {snapshot}
          petColor={profile.petColor}
          onfeed={() => (sheet = 'gain')}
          onprotect={() => (sheet = 'deposit')}
          oncustomize={() => (sheet = 'profile')}
        />
      {:else if tab === 'insights'}
        <Insights
          {snapshot}
          investPercent={profile.investPercent}
          ongain={() => (sheet = 'gain')}
          onexpense={() => (sheet = 'expense')}
          onaddBill={() => (sheet = 'bill')}
          onaddInvestment={() => (sheet = 'investment')}
        />
      {:else if tab === 'journey'}
        <Journey
          {snapshot}
          petColor={profile.petColor}
          targetMonths={profile.targetMonths}
          investPercent={profile.investPercent}
          ongain={() => (sheet = 'gain')}
          onreserve={(isDeposit) => (sheet = isDeposit ? 'deposit' : 'withdraw')}
        />
      {:else}
        <Account />
      {/if}
    </main>

    <nav class="mobile-nav" aria-label="Abas no celular">
      {#each tabs as item (item.id)}
        <button
          type="button"
          class="tab"
          class:active={tab === item.id}
          aria-current={tab === item.id ? 'page' : undefined}
          onclick={() => (tab = item.id)}
        >
          <span class="tab-icon"><Icon name={item.icon} /></span>
          <span class="tab-title">{item.title}</span>
          {#if item.badge}<span class="tab-badge">{item.badge}</span>{/if}
        </button>
      {/each}
    </nav>
  </div>

  {#if sheet === 'gain'}
    <GainWizard onclose={close} />
  {:else if sheet === 'expense'}
    <EntryForm onclose={close} />
  {:else if sheet === 'bill'}
    <BillForm onclose={close} />
  {:else if sheet === 'deposit' || sheet === 'withdraw'}
    <ReserveForm isDeposit={sheet === 'deposit'} onclose={close} />
  {:else if sheet === 'investment'}
    <InvestmentForm onclose={close} />
  {:else if sheet === 'profile'}
    <Modal title="Editar perfil" onclose={close}>
      <ProfileForm onsaved={close} oncancel={close} />
    </Modal>
  {/if}
{/if}

<Toast />

<style>
  .onboarding {
    max-width: 600px;
    margin: 0 auto;
    padding: 24px 16px 48px;
  }
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    background: color-mix(in srgb, var(--surface) 84%, transparent);
    backdrop-filter: blur(18px);
    border-bottom: 1px solid var(--border);
  }
  .topbar-inner {
    max-width: 980px;
    margin: 0 auto;
    padding: 10px 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: none;
    color: var(--text);
    padding: 4px 0;
    font-weight: 800;
    font-size: 1.05rem;
    letter-spacing: -0.02em;
  }
  .brand-mark {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    background: var(--accent);
    color: white;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .desktop-nav {
    display: none;
    gap: 4px;
    padding: 4px;
    border-radius: 99px;
    background: var(--surface-3);
    border: 1px solid var(--border);
  }
  .top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .sync-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.78rem;
  }
  .sync-pill.error {
    background: color-mix(in srgb, var(--red) 15%, transparent);
    color: var(--red);
    border-radius: 99px;
    padding: 4px 10px;
  }
  main {
    flex: 1;
    width: 100%;
    max-width: 980px;
    margin: 0 auto;
    padding: 16px 16px 32px;
    box-sizing: border-box;
  }
  .mobile-title {
    font-size: 1.75rem;
    letter-spacing: -0.02em;
    margin: 0 0 14px;
  }
  .mobile-nav {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: space-around;
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
    background: color-mix(in srgb, var(--surface) 88%, transparent);
    backdrop-filter: blur(18px);
    border-top: 1px solid var(--border);
    z-index: 10;
  }
  .tab {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 2px;
    flex: 1;
    max-width: 120px;
    padding: 6px 2px;
    background: none;
    color: var(--muted);
    font-size: 0.7rem;
    font-weight: 600;
    border-radius: 12px;
  }
  .tab.active {
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 12%, transparent);
  }
  .tab-icon {
    display: inline-flex;
    font-size: 1.25rem;
  }
  .tab-title {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tab-badge {
    position: absolute;
    top: 2px;
    right: calc(50% - 22px);
    min-width: 16px;
    padding: 1px 4px;
    border-radius: 99px;
    background: var(--red);
    color: white;
    font-size: 0.65rem;
    line-height: 14px;
  }
  .hide-sm {
    display: none;
  }
  @media (min-width: 800px) {
    .desktop-nav {
      display: flex;
    }
    .mobile-nav,
    .mobile-title {
      display: none;
    }
    .desktop-nav .tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 0.88rem;
      padding: 6px 14px;
      border-radius: 99px;
      max-width: none;
    }
    .desktop-nav .tab.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: 0 1px 4px rgb(0 0 0 / 0.14);
    }
    .desktop-nav .tab-badge {
      position: static;
    }
    .hide-sm {
      display: inline;
    }
    main {
      padding: 24px 16px 40px;
    }
  }
</style>
