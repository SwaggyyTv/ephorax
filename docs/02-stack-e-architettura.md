# 02 · Stack e architettura

Lo stack è fissato (decisione D-01, confermata il 26/11/2026). Non aggiungere librerie fuori da questa lista senza scriverlo in `16-decisioni-aperte.md`.

## Stack

| Livello | Scelta | Versione minima |
|---|---|---|
| Linguaggio | TypeScript, `strict: true` | 5.5 |
| Monorepo | pnpm workspaces + Turborepo | pnpm 9, turbo 2 |
| App mobile | Expo (React Native) con Expo Router | SDK 52 |
| Pannello admin | Next.js App Router, solo client components dove serve | 15 |
| Backend | Supabase: Postgres 15, Auth, Storage, Realtime, Edge Functions, pg_cron | progetto in regione **eu-central-1** |
| Validazione | zod, schemi condivisi in `packages/shared` | 3 |
| Stato server | TanStack Query | 5 |
| Stato locale mobile | Zustand | 4 |
| Coda offline | expo-sqlite | — |
| Posizione | expo-location, solo foreground | — |
| Foto scontrino | expo-image-picker + expo-image-manipulator (JPEG, lato lungo 1600 px, qualità 0.7) | — |
| Notifiche push | expo-notifications + Expo Push Service | — |
| i18n | i18next + react-i18next, file in `packages/shared/i18n/{it,en}.json` | — |
| Date | date-fns + date-fns-tz, fuso **Europe/Rome** | 3 |
| Export | exceljs (Excel), pdfmake (PDF), dentro una Edge Function | — |
| Test | Vitest (unit), Playwright (admin e2e), Maestro (mobile e2e), pgTAP (SQL) | — |
| Lint e format | ESLint + Prettier, config condivisa | — |
| CI | GitHub Actions: lint, typecheck, test, migrazioni su DB effimero | — |

### Perché così

- **Expo**: un solo codice per iPhone e Android, gestisce notch, Dynamic Island e barre di sistema con `react-native-safe-area-context`. Distribuzione con TestFlight e Google Play test interno.
- **Next.js per l'admin**: gli admin lavorano dal browser, su Mac e Windows, senza installare niente.
- **Supabase**: Postgres con permessi per riga (RLS), login, archivio foto privato, tempo reale per chat e schermata Servizio. Regione UE per il GDPR.
- **Regole di business in Postgres** (funzioni RPC): la stessa regola vale per app e pannello, e un client modificato non può aggirarla.

## Struttura del repository

```
Ephorax/
├─ apps/
│  ├─ mobile/                 # Expo
│  │  ├─ app/                 # Expo Router: una cartella per scheda
│  │  │  ├─ (auth)/login.tsx
│  │  │  ├─ (tabs)/_layout.tsx
│  │  │  ├─ (tabs)/turni/index.tsx
│  │  │  ├─ (tabs)/turni/[shiftId].tsx
│  │  │  ├─ (tabs)/timbra.tsx
│  │  │  ├─ (tabs)/servizio.tsx
│  │  │  ├─ (tabs)/spese.tsx
│  │  │  ├─ (tabs)/chat/index.tsx
│  │  │  ├─ (tabs)/chat/[channelId].tsx
│  │  │  ├─ (tabs)/altro/...
│  │  │  ├─ (tabs)/pianifica.tsx       # admin
│  │  │  ├─ (tabs)/approva.tsx         # admin
│  │  │  └─ (tabs)/ore.tsx             # admin
│  │  ├─ src/components/      # componenti UI (vedi 10-design-system)
│  │  ├─ src/features/        # una cartella per funzione: punch, service, expenses...
│  │  ├─ src/offline/         # coda SQLite e sincronizzazione
│  │  └─ src/lib/             # client supabase, query keys, location
│  └─ admin/                  # Next.js
│     ├─ app/(auth)/login/page.tsx
│     ├─ app/(panel)/calendario/page.tsx
│     ├─ app/(panel)/operatori/page.tsx
│     ├─ app/(panel)/operatori/[id]/page.tsx
│     ├─ app/(panel)/cani/page.tsx
│     ├─ app/(panel)/ferie/page.tsx
│     ├─ app/(panel)/ore/page.tsx
│     ├─ app/(panel)/spese/page.tsx
│     ├─ app/(panel)/report/page.tsx
│     ├─ app/(panel)/registro/page.tsx
│     └─ app/(panel)/impostazioni/...
├─ packages/
│  ├─ shared/                 # tipi DB generati, zod, regole pure, i18n
│  │  ├─ src/db.types.ts      # generato: supabase gen types
│  │  ├─ src/schemas/         # zod per ogni input RPC
│  │  ├─ src/rules/           # funzioni pure: workMinutes, inZone, conflicts (copia client)
│  │  └─ i18n/it.json, en.json
│  ├─ tokens/                 # design token (colori, spazi, raggi, tipografia)
│  └─ config/                 # eslint, tsconfig, prettier
├─ supabase/
│  ├─ migrations/             # SQL numerati: 0001_schema.sql, 0002_rls.sql, 0003_rpc.sql...
│  ├─ functions/              # Edge Functions: push, export, cron-*
│  ├─ seed.sql                # dati di esempio del mockup
│  └─ tests/                  # pgTAP
├─ docs/                      # questi documenti
└─ Ephorax Mockup.html
```

## Flusso dei dati

```
App mobile / Pannello admin
   │  letture: SELECT diretti sulle tabelle, filtrati da RLS
   │  scritture di business: supabase.rpc('nome_funzione', {...})
   │  scritture semplici (anagrafiche admin): INSERT/UPDATE con RLS
   ▼
Postgres (Supabase)
   │  funzioni RPC: controllano permessi, regole, scrivono audit_log e notifications
   │  trigger: insert su notifications → webhook → Edge Function push
   ▼
pg_cron → Edge Functions cron-* (promemoria, scadenze, solleciti)
Storage bucket "receipts" (privato, URL firmati 10 minuti)
Realtime: chat_messages, time_entries, shifts (schermata Servizio)
```

Regola fissa: **ogni azione elencata in `07-api.md` passa da una RPC**. Il client non fa mai `update` diretti su `time_entries`, `breaks`, `expense_reports`, `shift_swaps`, `leave_requests`, `shifts.service_status`.

## Ambienti

| Ambiente | Supabase | App mobile | Admin |
|---|---|---|---|
| `local` | `supabase start` (Docker) | Expo Go o dev build su simulatore | `pnpm --filter admin dev` |
| `staging` | progetto `ephorax-staging` | build interna (TestFlight interno, Play test interno) | Vercel preview |
| `production` | progetto `ephorax-prod` | TestFlight esterno o app privata, Play produzione chiusa | Vercel production |

Variabili d'ambiente (file `.env.example` da creare):

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # solo Edge Functions e CI, mai nei client
EXPO_ACCESS_TOKEN=                # solo Edge Function push
```

## Comandi

```
pnpm install
pnpm dev                 # avvia admin e mobile in parallelo
pnpm db:start            # supabase start
pnpm db:reset            # applica migrazioni + seed
pnpm db:types            # rigenera packages/shared/src/db.types.ts
pnpm test                # vitest + pgTAP
pnpm e2e:admin           # playwright
pnpm lint && pnpm typecheck
```

## Convenzioni

- Nomi tabelle e colonne in inglese, `snake_case`. Testi utente solo da i18n, mai stringhe nel codice.
- Orari salvati come `timestamptz` in UTC. Mostrati in Europe/Rome. Formato orario `HH:mm`, date `ven 27 nov`.
- Importi in **centesimi interi** (`amount_cents`). Mai float per il denaro.
- Ogni RPC restituisce `jsonb` con la forma `{ ok: true, data }` oppure solleva un errore con `code` da `07-api.md`.
- Un componente per file. Nessun file sopra 300 righe: dividi.
- Commit piccoli, uno per ticket di `14-piano-di-lavoro.md`, messaggio `T-xx: descrizione`.
