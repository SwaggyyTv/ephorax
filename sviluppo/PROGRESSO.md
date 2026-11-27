# Progresso

**Parte:** B · Tutti i test (Parte A chiusa il 2026-11-27)
**Ticket:** nessuno (Parte B)
**Aggiornato:** 2026-11-27

## Ultimo passo fatto
- Parte B punto 1: catalogo `sviluppo/catalogo-test.mjs` (350 test), `TEST.md` generato, casi TC-200+ in `docs/13`.
- `gh` 2.106 installato, manca `gh auth login`.

## Prossimo passo
Parte B, punto 2: ossatura monorepo (pnpm, turbo, Vitest, Playwright, pgTAP, Maestro, Deno) e workflow CI. Branch `parte-b`.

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
Nessun test ancora.

## Aspetta Andrea
- `gh auth login` (poi creo il repository privato `ephorax` e faccio push).
- Accessi staging (vedi `PER-ANDREA.md` quando c'è).
