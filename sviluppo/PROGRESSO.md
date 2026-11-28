# Progresso

**Parte:** B · Tutti i test (Parte A chiusa il 2026-11-27)
**Ticket:** nessuno (Parte B)
**Aggiornato:** 2026-11-28

## Ultimo passo fatto
- Punto 1 fatto (350 test). Punto 2 quasi: monorepo, ESLint, Vitest (progetti shared, tokens, mobile, admin, checks, backup-scripts, integ), Deno (`supabase/functions/deno.json`), app mobile e admin vuote con stub. Mancano config Playwright e Maestro.
- Punto 3: scritti tutti i test non e2e.
  - pgTAP di T-02…T-35 in `supabase/tests/` (aiuti comuni in `_tt.psql`), 44 file: in locale solo sintassi (`pnpm sql:check`).
  - Unit (shared, mobile, admin) e controlli di build: girano in locale, rossi per "non implementato" o file mancante.
  - Edge (Deno, `supabase/functions/_tests/`): type check ok; T-08 rossi per "non implementato"; gli altri solo in CI.
  - Integ: login del seed, db:types, parità dei conflitti.
- Decisioni nuove da confermare: D-28 (p_offline), D-29 (header `x-webhook-secret`), D-30 (`EXPO_PUSH_URL`). Contratti dei test in `DECISIONI.md`.
- Attenzione: TC-207 in locale scrive l'errore di `supabase gen types` in `packages/shared/src/db.types.ts` (non c'è Docker): cancellarlo.

## Prossimo passo
Punto 3: test e2e Playwright (pannello, PWA WebKit iPhone) con un file `testIDs` comune, flussi Maestro, `PER-ANDREA.md` (prove sui dispositivi). Poi `catalogo.mjs check` pulito e merge in `main` "Parte B: test". Branch `parte-b`.

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | `npx pnpm@9` → 9.15.9 ok (corepack 0.35); `pnpm` non è nel PATH, quindi `test-all.mjs` in locale non trova `pnpm` |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | **non disponibile**: Docker Desktop installato ma il motore risponde 500. Ricontrollato il 27/11 alle 18:50: `VirtualizationFirmwareEnabled = False` e nessun hypervisor. Si sblocca solo attivando VT-x / AMD-V nel BIOS |
| gh | ok, autenticato (scope workflow); repo privato SwaggyyTv/ephorax |
| git | remote `origin` = github.com/SwaggyyTv/ephorax (privato) |
| Maestro / emulatore | solo in CI (niente virtualizzazione) |
| Rete | npm, GitHub, Supabase, Cloudflare, Expo, deno.land, esm.sh, jsr.io, OSM: raggiungibili |
| Canvas di design | apribile |

Strategia: DB, Edge Functions, Maestro, EAS in GitHub Actions; in locale lint, typecheck, Vitest, build statiche, Playwright. Postgres in locale non c'è: i test SQL si controllano solo come sintassi.

## Test
Gate: nessun ticket fatto (verde vuoto). `test:all`: rosso come deve. `node scripts/catalogo.mjs check`: 104 problemi, quasi tutti file e2e (Playwright, Maestro) e PER-ANDREA.md.

## Aspetta Andrea
- Facoltativo: virtualizzazione nel BIOS, per avere Docker e `supabase start` in locale.
- Accessi staging (vedi `PER-ANDREA.md` quando c'è).
