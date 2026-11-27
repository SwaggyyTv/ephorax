# Risposte di Andrea (Parte A)

## Primo giro (27/11/2026)
| # | Domanda | Risposta / default applicato |
|---|---|---|
| 1 | Documenti aggiornati | Copiati da Andrea in `docs/` (01…18 + README), `CLAUDE.md` e mockup aggiornati (ora 07:40). Vale il mockup locale, non quello online. `PROMPT-SVILUPPO.md` = `sviluppo/PROMPT.md` |
| 2 | Repository | Ok: creo io un repository GitHub **privato** `ephorax`, push e merge in `main` (squash) li faccio io |
| 3 | `gh` | Ok: lo installo; Andrea fa `gh auth login` |
| 4 | Docker | Non disponibile sul PC (virtualizzazione spenta nel firmware) |
| 5 | Maestro / emulatore | "scarica ok", ma senza virtualizzazione l'emulatore non parte → Maestro solo in CI |
| 6–11 | Accessi staging (Supabase, Cloudflare, Expo, Firebase, SMTP, R2/age) | Non ancora dati → lavoro in locale e in CI, passi pronti in `PER-ANDREA.md` |
| 12 | Fin dove arrivare | Staging sì quando ci sono gli accessi; **produzione, inviti reali, link APK mai senza un sì esplicito di Andrea, ogni volta** |
| 13 | Email per lo staging | Nessun invio reale finché Andrea non indica gli indirizzi |
| 14 | Prove sui dispositivi | Preparate in `PER-ANDREA.md` a fine Fase 0 (T-08) e a fine di ogni fase; non bloccano |

## Secondo giro (27/11/2026) — "ok su tutto, il sottodominio è k9pro"
| # | Domanda | Risposta / default applicato |
|---|---|---|
| 1 | Lettura delle risposte | Sì a tutti i default del primo giro |
| 2 | Virtualizzazione | Non si tocca: DB, Edge Functions, Maestro, EAS solo in GitHub Actions; in locale lint, typecheck, Vitest, build statiche, Playwright sugli export e un Postgres portatile (npm) per prove veloci. Un test conta passato solo in CI |
| 3 | Password seed | `seed.sql` crea gli utenti con password inutilizzabile; `pnpm db:seed-passwords` le imposta da `SEED_PASSWORD` (`.env` locale / secret CI); TOTP degli admin del seed da `SEED_TOTP_SECRET`. Solo DB locale e CI |
| 4 | Seed vs TC-23/24/116 | La preparazione del test chiude prima le timbrature aperte su s3 |
| 5 | Scadenze certificazioni del seed | Contate da lunedì 23/11 come nel mockup (`exp:4` = ven 27/11) |
| 6 | Versioni | Ultime stabili compatibili, stesse librerie |
| 7 | Librerie citate nei documenti | Ammesse: expo-secure-store, expo-local-authentication, react-native-safe-area-context, AsyncStorage, NetInfo, expo-status-bar, idb-keyval |
| 8 | D-25, D-26, D-27 | Confermati i default |
| 9 | Sottodominio Cloudflare (D-24) | **`k9pro`** → `ephorax-app.k9pro.workers.dev`, `ephorax-admin.k9pro.workers.dev` (+ `-staging`) |
