# Progresso

**Parte:** B · Tutti i test (Parte A chiusa il 2026-11-27)
**Ticket:** nessuno (Parte B)
**Aggiornato:** 2026-11-27

## Ultimo passo fatto
- Parte B punto 1 fatto (350 test, copertura R/M/A/errori/RPC piena: `node scripts/copertura.mjs`). Punto 2 in parte: radice monorepo, ESLint, Vitest, `supabase init`, `test:gate`/`test:all` (`scripts/test-run.mjs`).
- `gh` 2.106 installato, manca `gh auth login`.

## Prossimo passo
Parte B: punto 2 quasi chiuso (manca config Playwright/Maestro/Deno e app vuote). Punto 3: T-05 scritto (rosso per funzioni mancanti); prossimi T-01, T-02…T-04 (pgTAP), T-03, poi T-06+. Branch `parte-b`.

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | `npx pnpm@9` → 9.15.9 ok (corepack 0.35) |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | **non disponibile**: virtualizzazione spenta nel firmware → niente `supabase start` né emulatore in locale |
| gh | 2.106 installato; serve `gh auth login` di Andrea |
| git | ok; **nessun remote** finché non c'è `gh` autenticato |
| Maestro / emulatore | solo in CI (niente virtualizzazione) |
| Rete | npm, GitHub, Supabase, Cloudflare, Expo, deno.land, esm.sh, jsr.io, OSM: raggiungibili |
| Canvas di design | apribile |

Strategia: DB, Edge Functions, Maestro, EAS in GitHub Actions; in locale lint, typecheck, Vitest, build statiche, Playwright, Postgres portatile per prove veloci.

## Test
Gate: nessun ticket fatto (verde vuoto). `test:all --layer unit`: rosso, file di test ancora da scrivere.

## Aspetta Andrea
- `gh auth login` (poi creo il repository privato `ephorax` e faccio push).
- Accessi staging (vedi `PER-ANDREA.md` quando c'è).
