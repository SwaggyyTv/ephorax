# Progresso

**Parte:** B · Tutti i test (Parte A chiusa il 2026-11-27)
**Ticket:** nessuno (Parte B)
**Aggiornato:** 2026-11-27

## Ultimo passo fatto
- Parte B punto 1 fatto (350 test, copertura R/M/A/errori/RPC piena: `node scripts/copertura.mjs`). Punto 2 in parte: radice monorepo, ESLint, Vitest, `supabase init`, `test:gate`/`test:all` (`scripts/test-run.mjs`).
- Punto 3: scritti i test di T-01, T-02, T-03, T-04, T-05. Fase 0 completa tranne T-06, T-07, T-08.
  - pgTAP in `supabase/tests/` (t02-*, t03-*, t04-seed). Solo controllo di sintassi in locale (parser di Postgres 17): non c'è un Postgres qui. Passano o falliscono davvero solo in CI.
  - TC-207 (`db:types`) e TC-240 (login del seed) vanno nello strato `integ` (dopo `supabase start`); `scripts/needs.mjs` usa la stessa regola degli strati di `test-run.mjs`.
  - TC-424 (config Auth) gira in locale: rosso per la ragione giusta (`minimum_password_length` 6, TOTP spento: li sistema T-03).
- `gh` 2.106 installato, manca `gh auth login`.

## Prossimo passo
Parte B punto 3: test di T-06 e seguenti (T-06, T-07 sono e2e/build: Playwright e Maestro). Poi chiudere il punto 2 (config Playwright, Maestro, Deno e app vuote). Branch `parte-b`.

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | `npx pnpm@9` → 9.15.9 ok (corepack 0.35); `pnpm` non è nel PATH, quindi `test-all.mjs` in locale non trova `pnpm` |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | **non disponibile**: Docker Desktop installato ma il motore risponde 500. Ricontrollato il 27/11 alle 18:50: `VirtualizationFirmwareEnabled = False` e nessun hypervisor. Si sblocca solo attivando VT-x / AMD-V nel BIOS |
| gh | 2.106 installato; serve `gh auth login` di Andrea |
| git | ok; **nessun remote** finché non c'è `gh` autenticato |
| Maestro / emulatore | solo in CI (niente virtualizzazione) |
| Rete | npm, GitHub, Supabase, Cloudflare, Expo, deno.land, esm.sh, jsr.io, OSM: raggiungibili |
| Canvas di design | apribile |

Strategia: DB, Edge Functions, Maestro, EAS in GitHub Actions; in locale lint, typecheck, Vitest, build statiche, Playwright. Postgres in locale non c'è: i test SQL si controllano solo come sintassi.

## Test
Gate: nessun ticket fatto (verde vuoto). `test:all`: rosso, file di test di T-06 e seguenti ancora da scrivere (`node scripts/catalogo.mjs check`: 266 file mancanti).

## Aspetta Andrea
- `gh auth login` (poi creo il repository privato `ephorax` e faccio push). Senza, la CI non gira e nessun test del database può passare.
- Facoltativo: virtualizzazione nel BIOS, per avere Docker e `supabase start` in locale.
- Accessi staging (vedi `PER-ANDREA.md` quando c'è).
