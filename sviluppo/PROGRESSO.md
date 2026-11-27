# Progresso

**Parte:** A · Capire e chiedere (secondo giro di domande inviato)
**Ticket:** nessuno
**Aggiornato:** 2026-11-27

## Ultimo passo fatto
- Salvato `sviluppo/PROMPT.md`, aggiunta riga in cima a `CLAUDE.md`, `git init` con primo commit (solo locale: nessun remote).
- Controllato l'ambiente (sotto).
- Trovato un blocco: i documenti nel repository sono una versione precedente a quella del prompt (mancano `docs/17`, `docs/18`, T-08, T-31b, D-24…D-27, PWA, Cloudflare, backup age/R2, "Limiti dei piani gratuiti").
- Mandate le domande della Parte A ad Andrea.

## Prossimo passo
Leggere le risposte al secondo giro. Poi scrivere `sviluppo/RISPOSTE.md` (risposte + default), "Parte A chiusa" qui, commit, push e Parte B.

Documenti aggiornati ricevuti e letti per intero (01…18, README, CLAUDE.md, mockup con ora 07:40).

## Ambiente (provato il 2026-11-27, PC Windows 11 di Andrea, F:\Ephorax)
| Cosa | Esito |
|---|---|
| Node | v24.20.0 ok |
| pnpm | non installato globalmente; `npx pnpm@9` → 9.15.9 ok (corepack 0.35 presente) |
| Supabase CLI | `npx supabase` → 3.4.0 ok |
| Deno | `npx deno` → 2.9.6 ok |
| Docker | 29.9.3 installato ma **non disponibile** (Andrea, 27/11): virtualizzazione spenta nel firmware (`VirtualizationFirmwareEnabled = False`) → niente `supabase start` né emulatore Android in locale |
| gh | **non installato** |
| git | 2.55 ok; **nessun remote** |
| Playwright browser | non ancora installati (si installano con `pnpm exec playwright install`) |
| Maestro / emulatore Android / adb | **non presenti** (nessun SDK Android) → Maestro solo in CI |
| Java | 23.0.2 |
| Canvas di design | apribile (claude.ai, 41 file) |
| Mockup online | identico al locale (137.266 byte) |
| Rete | npm, GitHub, api.supabase.com, supabase.co, api.cloudflare.com, expo.dev, deno.land, esm.sh, jsr.io, tile.openstreetmap.org: tutti raggiungibili |

## Test
Nessun test ancora.

## Aspetta Andrea
- Risposte al secondo giro di domande della Parte A.
