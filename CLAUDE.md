Sviluppo in corso: prima di tutto leggi `sviluppo/PROMPT.md` e `sviluppo/PROGRESSO.md`.

# Ephorax

App interna per turni, timbrature, team leader di servizio, K9 e note spese. Le specifiche complete sono in `docs/`: inizia da `docs/README.md`. Le revisioni del 26/11/2026 (`docs/17-revisione-architettura.md`) e del 27/11/2026 (`docs/18-seconda-revisione.md`) spiegano perché alcune regole sono come sono.

## Regole di lavoro

- Lavora per ticket, nell'ordine di `docs/14-piano-di-lavoro.md`. Un ticket per volta, un commit per ticket (`T-xx: titolo`).
- Prima di scrivere codice per un ticket, leggi le sezioni che il ticket indica.
- Non inventare regole, testi o permessi. Se manca qualcosa o due documenti si contraddicono, aggiungi una riga in `docs/16-decisioni-aperte.md` e chiedi.
- Stack fissato in `docs/02-stack-e-architettura.md`. Nessuna libreria nuova senza chiedere.
- Le azioni di business passano dalle RPC di `docs/07-api.md`. Mai update diretti dal client su timbrature, pause, note spese, cambi, ferie, stato del servizio.
- Le RPC usano `app_now()`, mai `now()`.
- Testi utente solo da i18n (`packages/shared/i18n`). Colori e misure solo dai token (`packages/tokens`).
- Importi in centesimi interi. Orari in UTC, mostrati in Europe/Rome.
- Cita i codici `R-xx`, `M-xx`, `A-xx`, `TC-xx` nei commenti e nei nomi dei test.
- Un ticket è finito quando passano i suoi casi di `docs/13-test-e-accettazione.md`, più `pnpm lint` e `pnpm typecheck`.
- Deploy solo da GitHub Actions (vedi `docs/02`, sezione Rilascio): pannello e PWA come siti statici su Cloudflare Workers, APK con EAS. Niente deploy a mano in produzione.
- Resta dentro i piani gratuiti (`docs/02`, Limiti dei piani gratuiti): niente codice server nel pannello, niente elaborazione di immagini nelle Edge Functions.
- Mai segreti nel repository. `SUPABASE_SERVICE_ROLE_KEY` solo nelle Edge Functions e in CI.
