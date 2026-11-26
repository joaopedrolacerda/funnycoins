<script lang="ts">
  // Casa do bichinho, estilo Tamagotchi: ele reage ao que você faz com o dinheiro.
  import Icon from '../components/Icon.svelte';
  import Pet from '../components/Pet.svelte';
  import Bar from '../components/Bar.svelte';
  import FlowChart from '../components/FlowChart.svelte';
  import CategoryChart from '../components/CategoryChart.svelte';
  import PaceChart from '../components/PaceChart.svelte';
  import NetChart from '../components/NetChart.svelte';
  import { app } from '../lib/app.svelte';
  import { expensesByCategory, monthPace, monthlyFlow } from '../lib/charts';
  import { petReaction, reactionTitle } from '../lib/reactions';
  import type { Snapshot } from '../lib/game';
  import { catalog } from '../lib/game';
  import { pct } from '../lib/money';
  import { moodTitle, petColors, stageTitle } from '../lib/pet';
  import { moodIcon } from '../lib/icons';

  interface Props {
    snapshot: Snapshot;
    petColor: string;
    onfeed: () => void;
    onprotect: () => void;
    oncustomize: () => void;
  }

  let { snapshot, petColor, onfeed, onprotect, oncustomize }: Props = $props();

  let tip = $state<string | null>(null);
  let jumps = $state(0);

  // Reação passageira ao dinheiro (susto, preocupação, festa, orgulho). Tocar no bichinho dispensa a reação;
  // ela só volta com um motivo novo. A chave dispensada fica neste navegador.
  const SEEN_KEY = 'myapp.reactionSeen';
  function readSeen(): string | null {
    try {
      return localStorage.getItem(SEEN_KEY);
    } catch {
      return null;
    }
  }
  let seen = $state(readSeen());
  const candidate = $derived.by(() => {
    if (snapshot.petStage === 'egg') return null;
    const list = app.store.active('cashEntry').map((record) => ({ id: record.id, ...record.data }));
    return petReaction(list, Date.now(), app.store.profile?.data.monthlyEssentialCostCents ?? 0);
  });
  // Só em desenvolvimento: ?reacao=startled|worried|celebrating|proud força uma reação para ver o desenho.
  const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('reacao') : null;
  const reaction = $derived(
    forced && forced in reactionTitle
      ? { kind: forced as keyof typeof reactionTitle, message: `(teste) ${reactionTitle[forced as keyof typeof reactionTitle]}`, key: 'teste' }
      : candidate && candidate.key !== seen
        ? candidate
        : null,
  );

  function poke() {
    if (reaction) {
      // Guarda a chave antes: ao mudar `seen`, `reaction` já vira null.
      const key = reaction.key;
      seen = key;
      try {
        localStorage.setItem(SEEN_KEY, key);
      } catch {
        // Sem armazenamento: a reação volta ao recarregar, sem problema.
      }
    }
    jumps += 1;
    const tips = catalog().tips.filter((item) => item !== tip);
    tip = tips[Math.floor(Math.random() * tips.length)] ?? null;
  }

  const hungerDetail = $derived.by(() => {
    const days = snapshot.daysSinceLastEntry;
    if (days == null) return 'Ainda não comeu nada';
    if (days === 0) return 'Comeu hoje';
    if (days === 1) return 'Último registro foi ontem';
    return `Último registro há ${days} dias`;
  });

  // Gráficos: somas dos lançamentos (os importados dos bancos também).
  const entries = $derived(app.store.active('cashEntry').map((record) => record.data));
  const flow = $derived(monthlyFlow(entries, Date.now()));
  const slices = $derived(expensesByCategory(entries, Date.now()));
  const pace = $derived(monthPace(entries, Date.now()));
  const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(Date.now());
  const categoryTitle = (id: string) =>
    id === 'rest' ? 'Demais categorias' : (catalog().categories.find((item) => item.id === id)?.title ?? id);

  const reactionIcon = { startled: 'alert', worried: 'cloudRain', celebrating: 'party', proud: 'trophy' } as const;

  const needs = $derived([
    { title: 'Fome', icon: 'utensils' as const, value: snapshot.petNeeds.hunger, color: 'var(--orange)', detail: hungerDetail },
    { title: 'Proteção', icon: 'shield' as const, value: snapshot.petNeeds.protection, color: 'var(--green)', detail: 'Cresce com a reserva de emergência' },
    { title: 'Alegria', icon: 'heart' as const, value: snapshot.petNeeds.joy, color: 'var(--pink)', detail: 'Contas em dia e guardar dinheiro no mês' },
  ]);
</script>

<div class="page">
  <div class="header">
    <span class="badge" style="background: color-mix(in srgb, {petColors[petColor]} 20%, transparent)"><Icon name="sparkles" /> {stageTitle[snapshot.petStage]}</span>
    <span class="mood">
      {#if reaction}
        <Icon name={reactionIcon[reaction.kind]} /> {reactionTitle[reaction.kind]}
      {:else}
        <Icon name={moodIcon[snapshot.petMood] ?? 'smile'} /> {moodTitle[snapshot.petMood]}
      {/if}
    </span>
    <button type="button" class="secondary small" onclick={oncustomize}><Icon name="palette" /> Personalizar</button>
  </div>

  {#key tip}
    <p class="bubble" aria-live="polite">{tip ?? reaction?.message ?? snapshot.petMessage}</p>
  {/key}

  <button type="button" class="pet-button" onclick={poke} aria-label="Toque para ouvir uma dica">
    {#key jumps}
      <div class:jump={jumps > 0} class="react-{reaction?.kind ?? 'none'}">
        <Pet stage={snapshot.petStage} mood={snapshot.petMood} color={petColor} size={170} reaction={reaction?.kind} />
      </div>
    {/key}
  </button>

  <section class="card needs">
    {#each needs as need (need.title)}
      <div class="need">
        <div class="row">
          <strong style="color: {need.color}"><Icon name={need.icon} /> {need.title}</strong>
          <span class="number">{pct(need.value)}</span>
        </div>
        <Bar value={need.value} color={need.value < 0.3 ? 'var(--red)' : need.color} label={need.title} />
        <span class="hint">{need.detail}</span>
      </div>
    {/each}
    {#if snapshot.nextEvolutionHint}
      <strong class="evolution" style="color: {petColors[petColor]}"><Icon name="arrowUp" /> {snapshot.nextEvolutionHint}</strong>
    {/if}
  </section>

  <div class="actions">
    <button type="button" class="action" style="--tint: var(--orange)" onclick={onfeed}>
      <span class="emoji"><Icon name="utensils" /></span>
      <strong>{snapshot.petStage === 'egg' ? 'Chocar' : 'Alimentar'}</strong>
      <small>Registrar ganho</small>
    </button>
    {#if !snapshot.isLevel1Complete}
      <button type="button" class="action" style="--tint: var(--green)" onclick={onprotect}>
        <span class="emoji"><Icon name="shield" /></span>
        <strong>Proteger</strong>
        <small>Guardar na reserva</small>
      </button>
    {/if}
  </div>

  {#if entries.length > 0}
    <section class="card">
      <h3>Ritmo dos gastos em {monthName}</h3>
      <PaceChart {pace} />
    </section>

    <section class="card">
      <h3>Gastos de {monthName}</h3>
      {#if slices.length > 0}
        <CategoryChart {slices} title={categoryTitle} />
      {:else}
        <p class="hint">Nenhum gasto registrado este mês.</p>
      {/if}
    </section>

    <section class="card">
      <h3>Quanto sobrou por mês</h3>
      <NetChart months={flow} />
    </section>

    <section class="card">
      <h3>Entradas e saídas</h3>
      <FlowChart months={flow} />
    </section>
  {/if}
</div>

<style>
  .header {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .badge {
    padding: 6px 12px;
    border-radius: 99px;
    font-weight: 700;
    font-size: 0.9rem;
  }
  .mood {
    flex: 1;
    font-weight: 700;
    color: var(--muted);
    font-size: 0.9rem;
  }
  .bubble {
    position: relative;
    margin: 0;
    padding: 14px;
    border-radius: 18px;
    background: var(--surface-2);
    text-align: center;
    animation: fade 0.3s ease;
  }
  .bubble::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -9px;
    translate: -50% 0;
    border: 10px solid transparent;
    border-bottom: 0;
    border-top-color: var(--surface-2);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  .pet-button {
    display: flex;
    justify-content: center;
    background: none;
    padding: 0;
    /* Orelhas e coroa passam do quadro do desenho: espaço para não encostar no balão. */
    margin: 20px auto 0;
  }
  .jump {
    animation: jump 0.58s;
  }
  @keyframes jump {
    30% {
      transform: translateY(-36px);
      animation-timing-function: cubic-bezier(0.3, 1.6, 0.5, 1);
    }
  }
  .needs {
    display: grid;
    gap: 14px;
  }
  .need {
    display: grid;
    gap: 4px;
  }
  .number {
    font-variant-numeric: tabular-nums;
  }
  .evolution {
    margin-top: 4px;
  }
  .actions {
    display: flex;
    gap: 12px;
  }
  /* Compactos: ícone ao lado do texto. */
  .action {
    flex: 1;
    display: grid;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto;
    column-gap: 10px;
    align-items: center;
    text-align: left;
    padding: 8px 14px;
    border-radius: 14px;
    color: white;
    background: linear-gradient(color-mix(in srgb, var(--tint) 80%, white), var(--tint));
  }
  .emoji {
    grid-row: 1 / 3;
    font-size: 1.15rem;
    display: flex;
  }
  .action strong {
    font-size: 0.95rem;
    line-height: 1.2;
  }
  small {
    opacity: 0.85;
    font-size: 0.75rem;
    line-height: 1.2;
  }
  /* Movimento de cada reação. */
  .react-celebrating {
    animation: hop 0.6s ease-in-out 3;
  }
  .react-startled {
    animation: shake 0.5s ease-in-out 1;
  }
  .react-worried {
    animation: sway 2.4s ease-in-out infinite;
  }
  @keyframes hop {
    50% {
      translate: 0 -14px;
    }
  }
  @keyframes shake {
    20%,
    60% {
      translate: -6px 0;
    }
    40%,
    80% {
      translate: 6px 0;
    }
  }
  @keyframes sway {
    25% {
      rotate: -3deg;
    }
    75% {
      rotate: 3deg;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .jump,
    .bubble,
    .react-celebrating,
    .react-startled,
    .react-worried {
      animation: none;
    }
  }
</style>
