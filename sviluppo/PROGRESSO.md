# Progresso

**Parte:** D · Il codice (B chiusa il 28/11, C chiusa il 28/11)
**Ticket:** T-01 fatto; prossimo T-02
**Aggiornato:** 2026-11-28

## Ultimo passo fatto
- T-01 fatto (28/11): `packages/config` (ESLint, tsconfig, Prettier), pannello Next.js 16 con `output: 'export'`, app Expo SDK 58 con Expo Router (`web.output: single`, pacchetto `it.k9pro.ephorax`). TC-201, 202, 254 verdi in CI; lint, typecheck e audit ok.
- Parte B: run di CI del 28/11 letto. Ogni strato fallisce per il motivo giusto (non implementato, tabelle, file o app mancanti). Corretti due problemi dei test: permesso su `app.test_mode` (`pnpm db:test-mode`) e server finto delle push lasciato aperto (T-24). Merge "Parte B: test".
- Parte C: `sviluppo/PIANO.md` generato da `node scripts/piano.mjs` (docs/14 + catalogo + `sviluppo/piano-dati.mjs` per dipendenze e rischi); 33 ticket, 350 test, ognuno in un solo ticket. `piano.mjs check` nel gate.
- CI: Maestro solo su `main` e a mano (minuti).
- Attenzione: TC-207 in locale scrive l'errore di `supabase gen types` in `packages/shared/src/db.types.ts` (non c'è Docker): cancellarlo.

## Prossimo passo
T-02 su un ramo `t-02`: `supabase init` già fatto in Parte B? verificare; migrazione `0001_schema.sql` da docs/04, `app_now()`, `db:types`. Test: TC-203…214, TC-105, TC-207 (solo in CI).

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
Gate: T-01 verde. `test:all`: rosso come deve. Catalogo e piano: ok.

## Aspetta Andrea
- Facoltativo: virtualizzazione nel BIOS, per avere Docker e `supabase start` in locale.
- Accessi elencati in `PER-ANDREA.md`, quando arriviamo ai ticket che li usano.
