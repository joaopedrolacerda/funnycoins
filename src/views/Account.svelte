<script lang="ts">
  // Conta e sincronização com o backend.
  import Icon from '../components/Icon.svelte';
  import Modal from '../components/Modal.svelte';
  import { app } from '../lib/app.svelte';
  import { api, ApiError, bankApi } from '../lib/api';
  import { bankStatusLabel, bankTitle, connectBank, importMessage, needsReconnect, openPluggyWidget, type BankItem } from '../lib/bank';
  import { formatCodeInput, isCompleteCode } from '../lib/accountCode';
  import { loadTheme, saveTheme, THEMES, type Theme } from '../lib/theme';

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const devLogin = import.meta.env.DEV || import.meta.env.VITE_DEV_LOGIN === 'true';

  let name = $state('');
  let code = $state('');
  /** Mostra o aviso para guardar o código logo depois de criar a conta. */
  let justCreated = $state(false);
  let copied = $state(false);
  let busy = $state(false);
  let error = $state('');
  let confirmDialog = $state<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    action: () => void;
  } | null>(null);
  let googleButton = $state<HTMLDivElement>();
  let theme = $state<Theme>(loadTheme(localStorage));

  function chooseTheme(value: Theme) {
    theme = value;
    saveTheme(localStorage, document.documentElement, value);
  }

  async function run(task: () => Promise<void>) {
    busy = true;
    error = '';
    try {
      await task();
    } catch (failure) {
      error = failure instanceof ApiError || failure instanceof Error ? failure.message : 'Algo deu errado';
    } finally {
      busy = false;
    }
  }

  function createAccount() {
    void run(async () => {
      const account = await api.createCodeAccount();
      justCreated = true;
      await app.signIn(account);
    });
  }

  function signInWithCode(event: SubmitEvent) {
    event.preventDefault();
    if (!isCompleteCode(code)) return;
    const typed = formatCodeInput(code);
    void run(async () => {
      const session = await api.loginCode(typed);
      await app.signIn({ ...session, code: typed });
      code = '';
    });
  }

  async function copyCode() {
    if (!app.session?.code) return;
    await navigator.clipboard.writeText(app.session.code).catch(() => undefined);
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  function signInDev(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    void run(async () => app.signIn(await api.loginDev(name.trim())));
  }

  function deleteAccount() {
    confirmDialog = {
      title: 'Excluir conta?',
      message: 'Excluir a conta apaga todos os seus dados no servidor e neste navegador. Não dá para desfazer.',
      confirmLabel: 'Excluir minha conta',
      danger: true,
      action: () => void run(() => app.deleteAccount()),
    };
  }

  function confirmAction() {
    const action = confirmDialog?.action;
    confirmDialog = null;
    action?.();
  }

  // Botão "Entrar com Google", carregado só quando há um client ID configurado.
  $effect(() => {
    if (!googleClientId || app.session || !googleButton) return;
    const target = googleButton;
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      const google = (window as unknown as { google?: any }).google;
      google?.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response: { credential: string }) =>
          void run(async () => app.signIn(await api.loginGoogle(response.credential))),
      });
      google?.accounts.id.renderButton(target, { theme: 'outline', size: 'large', locale: 'pt-BR' });
    };
    document.head.append(script);
    return () => script.remove();
  });

  // Bancos conectados (Open Finance). `null` = o backend não tem a Pluggy configurada.
  let banks = $state<BankItem[] | null>([]);
  let bankMessage = $state('');

  async function loadBanks(token: string) {
    try {
      banks = (await api.bankItems(token)).items;
    } catch (failure) {
      banks = failure instanceof ApiError && failure.status === 404 ? null : banks;
    }
  }

  $effect(() => {
    if (app.session) void loadBanks(app.session.token);
  });

  function connect(updateItem?: string) {
    const session = app.session;
    if (!session) return;
    bankMessage = '';
    void run(async () => {
      const result = await connectBank(bankApi(session.token), openPluggyWidget, () => app.syncNow(), updateItem);
      if (result) bankMessage = `${bankTitle(result.item).name} conectado. ${importMessage(result.imported)}`;
      await loadBanks(session.token);
    });
  }

  function refreshBank(bank: BankItem) {
    const session = app.session;
    if (!session) return;
    bankMessage = '';
    void run(async () => {
      const result = await api.refreshBankItem(session.token, bank.itemId);
      await app.syncNow();
      bankMessage = `${bankTitle(bank).name}: ${importMessage(result.imported)}`;
      await loadBanks(session.token);
    });
  }

  function disconnectBank(bank: BankItem) {
    const session = app.session;
    if (!session) return;
    confirmDialog = {
      title: `Desconectar ${bankTitle(bank).name}?`,
      message: 'Os lançamentos já importados continuam salvos aqui.',
      confirmLabel: 'Desconectar',
      danger: true,
      action: () =>
        void run(async () => {
          await api.deleteBankItem(session.token, bank.itemId);
          bankMessage = `${bankTitle(bank).name} desconectado.`;
          await loadBanks(session.token);
        }),
    };
  }

  const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  const statusText: Record<string, string> = {
    offline: 'Só neste navegador',
    syncing: 'Sincronizando...',
    ok: 'Sincronizado',
    error: 'Não sincronizou',
  };
</script>

<div class="page">
  <section class="card">
    <h3>Sincronização</h3>
    <div class="row">
      <span>Situação</span>
      <strong class:expense={app.syncStatus === 'error'}>{statusText[app.syncStatus]}</strong>
    </div>
    {#if app.syncMessage}<p class="hint">{app.syncMessage}</p>{/if}
    {#if app.session}
      <div class="buttons">
        <button type="button" onclick={() => void app.syncNow()} disabled={app.syncStatus === 'syncing'}><Icon name="refresh" /> Sincronizar agora</button>
        <button
          type="button"
          class="secondary"
          onclick={() => {
            justCreated = false;
            void run(() => app.signOut());
          }}>Sair</button>
      </div>
    {:else}
      <p class="hint">Entre para guardar seus dados na nuvem e usar o mesmo bichinho no celular, no Mac e aqui.</p>
    {/if}
  </section>

  <section class="card">
    <h3>Aparência</h3>
    <div class="segmented" role="radiogroup" aria-label="Tema">
      {#each THEMES as option (option.value)}
        <button
          type="button"
          role="radio"
          aria-checked={theme === option.value}
          class:selected={theme === option.value}
          onclick={() => chooseTheme(option.value)}>{option.label}</button>
      {/each}
    </div>
    {#if theme === 'system'}<p class="hint">Segue o tema do seu aparelho.</p>{/if}
  </section>

  {#if app.session?.code}
    <section class="card code-card" class:highlight={justCreated}>
      <h3><Icon name="key" /> Seu código de acesso</h3>
      <div class="code-row">
        <code class="code">{app.session.code}</code>
        <button type="button" class="secondary small" onclick={() => void copyCode()}>
          <Icon name={copied ? 'check' : 'copy'} /> {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <p class="hint">
        {#if justCreated}
          <strong>Guarde este código agora.</strong> Ele é a única forma de entrar na sua conta em outro aparelho, e não
          dá para recuperá-lo se você perder.
        {:else}
          Use este código para entrar em outro aparelho. Não compartilhe: quem tiver o código vê seus dados.
        {/if}
      </p>
    </section>
  {/if}

  {#if !app.session}
    <section class="card">
      <h3>Primeira vez aqui?</h3>
      <p class="hint">Crie uma conta e receba um código para usar o mesmo bichinho em todos os seus aparelhos.</p>
      <button type="button" onclick={createAccount} disabled={busy}><Icon name="sparkles" /> Criar minha conta</button>
    </section>

    <section class="card">
      <h3>Já tenho um código</h3>
      <form class="form" onsubmit={signInWithCode}>
        <label class="field">
          <span class="label">Código de acesso</span>
          <input
            class="code-input"
            type="text"
            value={code}
            oninput={(event) => (code = event.currentTarget.value = formatCodeInput(event.currentTarget.value))}
            placeholder="XXXX-XXXX-XXXX"
            maxlength="14"
            autocomplete="one-time-code"
            autocapitalize="characters"
            spellcheck="false"
          />
        </label>
        <button type="submit" disabled={busy || !isCompleteCode(code)}><Icon name="key" /> Entrar</button>
      </form>
    </section>

    {#if googleClientId || devLogin}
      <section class="card">
        <h3>Outras formas de entrar</h3>
        {#if googleClientId}
          <div bind:this={googleButton}></div>
        {/if}
        {#if devLogin}
          <form class="form" onsubmit={signInDev}>
            <label class="field">
              <span class="label">Nome (login de desenvolvimento)</span>
              <input type="text" bind:value={name} maxlength="100" autocomplete="username" />
            </label>
            <button type="submit" disabled={busy || !name.trim()}>Entrar</button>
          </form>
        {/if}
      </section>
    {/if}
  {:else}
    {#if banks !== null}
      <section class="card">
        <h3><Icon name="landmark" /> Bancos conectados</h3>
        <p class="hint">
          Conecte sua conta pelo Open Finance e os gastos e entradas viram lançamentos sozinhos. Pagamento de fatura,
          transferência entre suas contas e investimentos ficam de fora.
        </p>
        {#each banks as bank (bank.itemId)}
          <div class="bank">
            <div>
              <strong>{bankTitle(bank).name}{#if bankTitle(bank).via}<span class="via"> · via {bankTitle(bank).via}</span>{/if}</strong>
              <span class="hint" class:expense={needsReconnect(bank.status)}>
                {bankStatusLabel(bank.status)}{bank.lastSyncedAt ? ` · importado em ${dateTime.format(bank.lastSyncedAt)}` : ''}
              </span>
            </div>
            <div class="buttons">
              {#if needsReconnect(bank.status)}
                <button type="button" class="small" onclick={() => connect(bank.itemId)} disabled={busy}><Icon name="key" /> Reconectar</button>
              {:else}
                <button type="button" class="secondary small" onclick={() => refreshBank(bank)} disabled={busy}><Icon name="refresh" /> Atualizar</button>
              {/if}
              <button type="button" class="secondary small" onclick={() => disconnectBank(bank)} disabled={busy} aria-label={`Desconectar ${bankTitle(bank).name}`}><Icon name="trash" /></button>
            </div>
          </div>
        {/each}
        <button type="button" onclick={() => connect()} disabled={busy}><Icon name="plus" /> Conectar banco</button>
        {#if bankMessage}<p class="hint" role="status">{bankMessage}</p>{/if}
      </section>
    {/if}

    <section class="card danger">
      <h3>Excluir conta</h3>
      <p class="hint">Apaga para sempre seus dados no servidor e neste navegador.</p>
      <button type="button" class="danger-button" onclick={deleteAccount} disabled={busy}>Excluir minha conta</button>
    </section>
  {/if}

  {#if error}<p class="expense" role="alert">{error}</p>{/if}
</div>

{#if confirmDialog}
  {@const current = confirmDialog}
  <Modal title={current.title} onclose={() => (confirmDialog = null)}>
    <p class="hint">{current.message}</p>
    {#snippet actions()}
      <button type="button" class="secondary" onclick={() => (confirmDialog = null)}>Cancelar</button>
      <button type="button" class={current.danger ? 'danger-button' : ''} onclick={confirmAction}>
        {current.confirmLabel}
      </button>
    {/snippet}
  </Modal>
{/if}

<style>
  .segmented {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: var(--track);
  }
  .segmented button {
    flex: 1;
    padding: 8px 10px;
    border-radius: 9px;
    background: transparent;
    color: var(--text);
    font-weight: 600;
  }
  .segmented button.selected {
    background: var(--surface);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.15);
  }
  .code-card.highlight {
    outline: 2px solid var(--accent);
  }
  .code-row {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }
  .code {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 1.4rem;
    font-weight: 700;
    letter-spacing: 0.08em;
  }
  .code-input {
    font-family: ui-monospace, 'SF Mono', Menlo, monospace;
    font-size: 1.2rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .bank {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .bank > div:first-child {
    display: flex;
    flex-direction: column;
  }
  .via {
    font-weight: 400;
    color: var(--muted);
    font-size: 0.9em;
  }
  .bank .buttons {
    margin-top: 0;
  }
  .buttons {
    display: flex;
    gap: 10px;
    margin-top: 8px;
  }
</style>
