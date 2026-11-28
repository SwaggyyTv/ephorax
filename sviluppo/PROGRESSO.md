# Progresso

**Parte:** B · Tutti i test (Parte A chiusa il 2026-11-27)
**Ticket:** nessuno (Parte B)
**Aggiornato:** 2026-11-28

## Ultimo passo fatto
- Punto 3: scritti **tutti** i test, `node scripts/catalogo.mjs check` → "catalogo ok".
  - pgTAP T-02…T-35 (`supabase/tests/`, aiuti in `_tt.psql`, ora con `tt.leave`): in locale solo sintassi.
  - Unit, controlli di build, Edge (Deno), integ: come prima.
  - e2e pannello (`apps/admin/e2e/`, Chromium 1280) e PWA (`apps/mobile/e2e/pwa/`, WebKit iPhone 13): aiuti in `e2e-support/`, testID in `packages/shared/src/testids.ts`, chiavi della memoria in `storage-keys.ts`.
  - 19 flussi Maestro (`apps/mobile/e2e/maestro/`, sottoflussi in `_lib/`) con il server di controllo `scripts/e2e-control.mjs`.
  - `sviluppo/PER-ANDREA.md`: accessi (solo nomi dei secret) e prove sui dispositivi.
- Decisioni nuove da confermare: D-28…D-30; D-31 (codice MFA) e D-32 (appId `it.k9pro.ephorax`) confermate da Andrea il 28/11. Contratti dei test in `DECISIONI.md`.
- CI: checkout e setup-node v5. Lanciato `workflow_dispatch` su `parte-b` per vedere i test girare e fallire per il motivo giusto.
- Attenzione: TC-207 in locale scrive l'errore di `supabase gen types` in `packages/shared/src/db.types.ts` (non c'è Docker): cancellarlo.

## Prossimo passo
Leggere il run di CI: ogni strato deve fallire per "non implementato" o app mancante, non per errori dei test. Correggere i test rotti. Poi merge in `main` con "Parte B: test" e Parte C (`PIANO.md`).

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | `npx pnpm@9` → 9.15.9 ok; `pnpm` non è nel PATH |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | **non disponibile** (virtualizzazione spenta nel BIOS) |
| gh | ok, autenticato (scope workflow); repo privato SwaggyyTv/ephorax |
| Maestro / emulatore | solo in CI |

Strategia: DB, Edge Functions, e2e, Maestro, EAS in GitHub Actions; in locale lint, typecheck, Vitest, `sql:check`.
Attenzione agli strumenti: in Bash i `\\` dentro gli heredoc diventano `\` e `String.replace` interpreta `$$`: per testi con barre o dollari usare Write o Edit.

## Test
Gate: nessun ticket fatto (verde vuoto). `test:all`: rosso come deve. Catalogo: ok.

## Aspetta Andrea
- Facoltativo: virtualizzazione nel BIOS, per avere Docker e `supabase start` in locale.
- Accessi elencati in `PER-ANDREA.md`, quando arriviamo ai ticket che li usano.
