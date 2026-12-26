# MyApp: site (Svelte)

Site do MyApp, um app de finanças pessoais gamificadas com um bichinho virtual estilo Tamagotchi.
A base de tudo é a **reserva de emergência**: só depois dela a pessoa passa a investir.

Este repositório é só o site. O projeto tem três repositórios, normalmente lado a lado em `~/Documents/funnycoins/`:
- `app/`: app SwiftUI, em `joaopedrolacerda/funnyCoins-app`. Tem a especificação completa das regras do jogo.
- `backend/`: API em Rust, em `joaopedrolacerda/funnyCoins-backend`.
- `web/`: este, em `joaopedrolacerda/funnycoins`.

Stack: Svelte 5 + Vite + TypeScript. Textos em português do Brasil, com tom amigável e de jogo.

## Regras obrigatórias
- **Toda mudança vem com testes, e todos os testes precisam passar** antes de dar a tarefa por concluída.
- O site **não reimplementa regra do jogo**. Tudo vem do WASM das regras, por `computeSnapshot` e `computeGainPlan` em `src/lib/game.ts`.
  - O WASM já gerado fica em `src/lib/rules/pkg`, no git. O código-fonte em Rust (`rust/rules`) sumiu em 13/11/2026, então hoje não dá para gerar outro.
  - Regra nova precisa entrar também no app (Swift) e nos fixtures.
- Ações do jogador ficam em `src/lib/actions.ts`, fora das telas, e são testadas. Exemplos: salvar ganho, pagar conta, depositar.
- Dinheiro é `number` inteiro em centavos. Para exibir, use `brl()`. Para digitar, use `CurrencyInput`, que lê com `centsFromTyping`.
- **Ícones**: SVG de traço fino com `currentColor`, por `<Icon name=... />`. Os desenhos ficam em `src/lib/icons.ts`, baseados no Lucide.
  Não use emojis na interface.

## Como validar
- `npm test` roda o Vitest. Os testes carregam o WASM real e rodam também os fixtures.
- `npm run check` roda o svelte-check e precisa terminar com 0 erros.
- `npm run build` gera o site em `dist/`.
- Imagem: `docker build -t funnycoins-web:local .` (o Docker fica em `/Applications/Docker.app/Contents/Resources/bin`).

### Fixtures
`fixtures/rules-fixtures.json` é uma **cópia** de `MyAppTests/Fixtures/rules-fixtures.json`, do repositório do app.
Os dois precisam ficar iguais: ao mudar um, copie para o outro.

## Rodar localmente
1. No repositório do backend: `cd rust && ALLOW_DEV_LOGIN=true cargo run -p myapp-backend` (porta 8080).
2. Aqui: `npm run dev` (porta 5173). O Vite repassa `/v1` e `/health` para `API_URL`, que por padrão é `http://127.0.0.1:8080`.

## Publicar (Railway)
- Serviço próprio no projeto `charismatic-essence`, ao lado da API (`funnycoins`, em https://funnycoins-production.up.railway.app).
- `Dockerfile` gera o site e serve com o Caddy (`Caddyfile`): `/health` responde `ok`, caminhos que não são arquivos devolvem o `index.html`,
  `/assets/*` fica em cache para sempre e o resto não fica em cache.
- Configuração no Railway: Dockerfile, `/health` como verificação e reinício ficam em `.railway/railway.ts` e só mudam com `railway config apply`; o `railway up` não lê esse arquivo.
  - Antes da primeira vez: `npm install` dentro de `.railway/`. Confira com `railway config plan` antes de aplicar.
  - O `partial` do arquivo limita a mudança a este serviço. Sem ele, o que não estiver declarado no projeto é apagado.
- Variáveis do serviço (entram no build como `ARG`):
  - `VITE_API_URL=https://funnycoins-production.up.railway.app` (obrigatória).
  - `VITE_GOOGLE_CLIENT_ID`, se o login do Google estiver configurado.
  - Não defina `VITE_DEV_LOGIN` em produção.
  - O Railway define `PORT` sozinho.
- No backend, `CORS_ORIGINS` precisa incluir o endereço do site.
- Para publicar de novo: `railway up --service <serviço do site> --ci`, desta pasta. O envio usa o `.railwayignore`.

## Arquitetura
```
src/lib/          lógica testável: store, sync, api, game (ponte WASM), actions, money, dates, pet
src/lib/rules/pkg WASM das regras (gerado, no git)
src/components/   Pet (bichinho em SVG), Icon, CurrencyInput, Modal, Ring, Bar, StepDots e gráficos (MonthSpending, CategoryChart, FlowChart)
src/views/        PetHome, Journey, CashFlow, Bills, Investments, Account
src/forms/        ProfileForm, GainWizard, EntryForm, BillForm, ReserveForm, InvestmentForm
fixtures/         casos das regras do jogo (cópia dos fixtures do app)
```

- Os dados ficam no `localStorage` no formato `SyncRecord` da API.
  - `RecordStore` segue as mesmas regras do app: `update` avança `updatedAt`, `softDelete` só marca, e as telas usam `active()`.
  - O perfil usado é o mais antigo.
- O site funciona sem login. Com login, sincroniza 1,5 s depois de cada alteração, a cada minuto e ao voltar o foco.
- A API autentica por `Authorization: Bearer`, sem cookies.
- **Login principal: código da conta.**
  - `POST /v1/auth/code/new` cria a conta e devolve um código como `K7QM-4XPA-9RTD`.
  - `POST /v1/auth/code` entra com o código. Aceita minúsculas, espaços e hífens.
  - O site guarda o código junto da sessão, no `localStorage`, para mostrá-lo na aba Conta.
  - O formato fica em `src/lib/accountCode.ts` e precisa ser igual ao de `rust/backend/src/auth.rs`, no repositório do backend.
- **Insights, Visão geral** (`src/views/Insights.svelte`): responde "como está o mês?". Seletor de mês, frase com a sobra e
  "O que mudou" (`MonthHeadline`), gastos por categoria ou lugar (`MonthSpending`), 6 meses com a sobra (`FlowChart`) e o
  resumo do que se tem hoje. Tocar num item abre as compras (`PurchasesModal`).
  - As contas ficam em `src/lib/monthReview.ts`, com testes: mês atual compara até o mesmo dia do anterior; variação só
    aparece com R$ 50 ou mais e 15% ou mais; no máximo 4 mudanças; compra parcelada não é conta nova.
  - Os saldos dos bancos vêm de `src/lib/wallet.svelte.ts`, buscados uma vez. A Carteira completa fica em Contas & Ativos.
  - Desenho em `docs/superpowers/specs/2026-12-25-insights-design.md`.
- Gráficos: as somas ficam em `src/lib/charts.ts`, com testes. Cores azul (entradas) e laranja
  (saídas) validadas para daltonismo, em claro e escuro; não use verde e vermelho juntos em gráfico.
- **Reações do bichinho** (`src/lib/reactions.ts`): camada passageira por cima do humor do jogo, que não muda as regras.
  Susto com gasto grande recente, preocupação com o ritmo do mês, festa com salário ou entrada grande, orgulho por
  gastar menos que no mês passado. Mudam o rosto em `Pet.svelte` e a fala do balão; tocar no bichinho dispensa.
  A mesma lógica e o mesmo desenho existem no app (`PetReaction.swift`, `PetView.swift`): mude os dois juntos.
  Em desenvolvimento, `?reacao=startled|worried|celebrating|proud` força uma reação para ver o desenho.
- **Contas fixas sugeridas** (`src/lib/billSuggestions.ts`): na aba Contas, pagamentos que se repetem todo mês nos
  lançamentos viram sugestões ("Adicionar" ou "Ignorar"; as ignoradas ficam em `myapp.billIgnored`).
  - Agrupa por quem recebeu, só com as letras (o mesmo pagamento muda de título entre meses e bancos).
  - Pelo menos 3 meses nos últimos 6, até 1,5 vez por mês, visto nos últimos 62 dias, valor estável
    (até 25% de variação em contas, 12% no resto, 3% em lazer). Mercado e transporte nunca entram.
  - A conta criada guarda `match` e os meses já pagos. Depois de cada sincronização, `syncBillPayments` marca como
    pagos os meses em que o pagamento chegou do banco, sem criar lançamento.
  - O app ainda não conhece `match`: se a conta for editada lá, perde a ligação.
- **Tema** (`src/lib/theme.ts`): Automático (segue o aparelho), Claro ou Escuro, na aba Conta, guardado em `myapp.theme`.
  - As cores ficam em `app.css` com `light-dark()`; o tema escolhido só muda o `color-scheme` por `data-theme` no `<html>`.
    Não use `@media (prefers-color-scheme)`: ele ignora a escolha da pessoa. Cor nova com versão escura vai como `light-dark()`.
  - Cores dos gráficos são globais: `--series-in` (azul) e `--series-out` (laranja).
  - Um script no `index.html` aplica o tema salvo antes de desenhar, para não piscar.
- Sair da conta mantém os dados no navegador. Excluir a conta apaga os dados no servidor e no navegador.
- O desenho do bichinho em `Pet.svelte` reproduz `PetView.swift`, do app, com as mesmas frações. As formas ficam em `src/lib/pet.ts`.
  Ao mudar a arte no app, mude no site também. O Filhote (bolinha redonda sem partes extras) continua intocável.
- Variáveis do site:
  - `VITE_API_URL` aponta para o backend. Vazio usa o proxy do Vite.
  - `VITE_GOOGLE_CLIENT_ID` liga o botão do Google.
  - `VITE_DEV_LOGIN=true` mostra o login só pelo nome fora do modo dev.
  - `VITE_PLUGGY_SANDBOX=true` mostra os bancos de teste da Pluggy no widget fora do modo dev.
- **Bancos conectados (Open Finance pela Pluggy)**, na aba Conta, só com login e só se o backend tiver a Pluggy configurada
  (sem ela, `/v1/bank/items` responde 404 e o cartão some).
  - Fluxo em `src/lib/bank.ts` (`connectBank`): connect token do backend → widget `pluggy-connect-sdk` → `POST /v1/bank/items` → sincroniza.
  - O SDK (versão fixa 2.14.2) é carregado com `import()` só ao clicar, fora do pacote principal.
  - As transações chegam como `cashEntry` comuns pela sincronização, com `source: "pluggy"` e `externalId` no `data`.

## Decisões em aberto
- Login com Apple: o backend já aceita o token, mas o site ainda não tem o botão.
- Client IDs da Apple (Services ID para o site) e do Google.
