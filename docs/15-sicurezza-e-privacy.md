# 15 · Sicurezza e privacy

## Accesso
- Login con email e password (Supabase Auth). Password minima 10 caratteri. Inviti e reset password partono dall'SMTP personalizzato (`noreply@k9pro.it`, D-27, `02`): con quello predefinito di Supabase non arriverebbero agli operatori.
- **Admin**: autenticazione a due fattori TOTP obbligatoria (Supabase MFA). Il pannello rifiuta una sessione senza livello `aal2`. `is_admin()` richiede `aal2`, quindi lo stesso vale per RPC, policy RLS e Edge Functions, anche dal telefono: l'app chiede il codice prima della sezione admin (M-01b).
- **Telefono dell'autenticatore perso**: un altro admin azzera l'MFA dal pannello (A-13, Edge Function `reset-mfa`, mai su sé stessi, registro `user.mfa_reset`). Se l'admin che l'ha perso è l'unico, lo sblocca solo chi ha l'accesso all'account Supabase (Dashboard → Authentication → utente → rimuovi il fattore MFA). Per questo: **almeno due admin attivi** con MFA, e l'accesso all'account Supabase protetto anch'esso con MFA e custodito da Andrea.
- **Nessuno si chiude fuori da solo**: un admin non può disattivarsi, togliersi il ruolo admin o azzerare il proprio MFA, e nessuna modifica può lasciare zero admin attivi (`LAST_ADMIN`; controllato da `set-user-active` e dal trigger `guard_profile_update`, `04`).
- Sessione mobile: su Android refresh token in `expo-secure-store` (non AsyncStorage). Sulla PWA iPhone il browser non ha un portachiavi: la sessione sta nello storage della PWA, isolato da Safari. Per compensare: se la PWA non viene aperta per `settings.pwa_inactivity_days` (30) giorni, all'apertura successiva esce da sola (confronta l'ultima apertura salvata sul telefono) e chiede di nuovo l'accesso; in più c'è il logout remoto con `set-user-active`. La scadenza per inattività delle sessioni di Supabase Auth esiste solo sui piani a pagamento: su Free i refresh token non scadono, per questo il controllo lo fa l'app. Sblocco con Face ID / impronta facoltativo all'apertura (`expo-local-authentication`), da attivare in Altro.
- Disattivare un utente (`active = false`, Edge Function `set-user-active`) blocca subito ogni RPC (`assert_active_user`) **e ogni lettura** (le policy partono da `is_active_user()`), revoca le sessioni e cancella i token push. Il JWT già emesso resta valido fino a 1 ora, ma non serve più a niente.
- Logout dal telefono: `unregister_push_token`, poi si svuotano cache, coda e foto (con conferma se la coda non è vuota, `12`).
- `app_now()` accetta un orario finto solo con `app.test_mode = 'on'`, mai in produzione.

## Dati
- Backend in UE (Supabase eu-central-1). Cifratura in transito (TLS) e a riposo (gestita da Supabase).
- Nomi in codice per clienti e VIP (`projects.code_name`). Il nome reale non entra mai nel sistema. Anche luogo e coordinate di un progetto sono dati sensibili (es. la residenza di un VIP): un operatore vede solo i progetti su cui lavora (`03`).
- Scontrini in bucket **privato**, accesso solo con URL firmati da 10 minuti.
- Posizione salvata solo all'entrata e nell'SOS (vedi `12-offline-e-posizione.md`). Mai nel registro (`audit_log` non contiene coordinate).
- Scontrini: niente sovrascrittura, cancellazione solo dei file non collegati, upload limitato a JPEG fino a 2 MB (`03`).
- Il telefono dell'operatore è personale: cache e coda nella cartella privata dell'app, cancellate al logout.
- `SUPABASE_SERVICE_ROLE_KEY` solo nelle Edge Functions e in CI. Mai nei client, mai nel repository. Il pannello su Cloudflare non ne ha bisogno: usa solo la chiave anon con il JWT dell'admin. `CLOUDFLARE_API_TOKEN` e `EXPO_TOKEN` solo nei segreti di GitHub Actions.
- Pannello e PWA servono intestazioni di sicurezza dal file `_headers` di ciascun sito statico (`02`; un sito statico non ha middleware): `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin`, `Content-Security-Policy` che permette solo il proprio indirizzo e Supabase (`https://<progetto>.supabase.co` e `wss://<progetto>.supabase.co` per Realtime; immagini anche `blob:` e `data:`). Il pannello in più `X-Frame-Options: DENY` e, per le mappe (D-25), le tile `https://tile.openstreetmap.org` in `img-src`.
- Limite della CSP del pannello: l'export statico di Next inserisce script inline e senza server non si possono usare i nonce, quindi `script-src 'self' 'unsafe-inline'`. Il rischio resta basso perché React non inserisce HTML scritto dagli utenti: nel codice è vietato `dangerouslySetInnerHTML` (regola ESLint). Per la PWA (export di Expo) si prova prima `script-src 'self'` senza `unsafe-inline`.
- L'APK è firmato con la chiave gestita da EAS; il link di download si dà solo agli operatori, ma un APK non è segreto: la sicurezza sta nel login e nella RLS.
- Nessun dato personale nei log applicativi e negli strumenti di errore (Sentry facoltativo, con `beforeSend` che toglie email, telefono, coordinate).

## Registro
Ogni azione sensibile scrive in `audit_log` (R-90), comprese le modifiche alle anagrafiche fatte direttamente dal pannello (trigger `audit_master_data`). Il registro non si modifica e non si cancella (nessuna policy di update/delete, nemmeno per gli admin; `revoke update, delete, truncate on audit_log from authenticated`).

## Conservazione
- Timbrature, pause, posizioni, SOS, chat: 18 mesi (`settings.retention_months`), poi cancellati dal job mensile (D-21). Le ore di un mese si cancellano solo se il mese è chiuso ed esportato (R-95).
- Notifiche: 90 giorni (`settings.notification_keep_days`), poi cancellate dal job di pulizia.
- Spese e note spese: non si cancellano. Scontrini: dopo l'approvazione finiscono nel PDF archivio mensile, che un admin conserva fuori da Supabase; solo dopo la sua conferma, e solo se il PDF ha anche la copia di backup, le foto originali si cancellano (D-04, R-78). Dove conservare i PDF (computer dell'azienda più una seconda copia, es. un disco o un cloud aziendale) lo decide l'azienda: sono dati personali e fiscali.
- Prima della prima cancellazione delle foto originali in produzione, un PDF di prova va approvato dal commercialista (D-23).

## Backup e ripristino
Supabase Free non fa backup. Il job notturno di GitHub Actions (`02`, Rilascio) salva:

| Cosa | Come | Quanto resta su R2 |
|---|---|---|
| Database | `supabase db dump` dal Session pooler in tre file: ruoli, schema, dati (`--data-only --use-copy`, compresi gli utenti di Auth) | dump giornalieri 30 giorni, quello del primo del mese 13 mesi |
| Scontrini (`receipts`) | i file nuovi dall'ultimo backup, uno per uno | 400 giorni (dopo, sono comunque nei PDF) |
| PDF di archivio (`archives`) | i file nuovi; poi `archive_backed_up_at` sulla nota | per sempre |

Tutto viene cifrato con `age` prima di uscire da GitHub Actions. Stima dello spazio su R2 con 20 persone e circa 15 scontrini a testa al mese: circa 2 GB il primo anno, poi circa 1 GB in più all'anno (i PDF). I 10 GB gratuiti bastano per diversi anni.

- **La chiave privata `age`** decifra tutti i backup: non sta su GitHub, Cloudflare o Supabase. Si tiene in **due posti**: il gestore di password di un admin e una copia stampata in un luogo sicuro dell'azienda. Senza la chiave i backup non servono a niente; con la chiave si legge tutto, quindi è un dato personale da custodire come tale.
- **Avviso se il backup non riesce**: il job, quando finisce bene, scrive `job_runs(job = 'backup')` nel database. Se manca da 36 ore, `job_backup_check` manda `backup_missing` agli admin (`11`). Così l'avviso arriva anche se il job non parte affatto. In più GitHub manda un'email quando un job pianificato fallisce, a chi ha modificato per ultimo la pianificazione del workflow: deve essere un admin che legge quella casella.
- **Prova di ripristino mensile sul PC di Andrea (D-70)**: il 2 di ogni mese un'attività pianificata di Windows scarica da R2 il backup mensile, lo decifra con la chiave `age` (sul PC solo cifrata con DPAPI dell'utente, mai su GitHub, Cloudflare o Supabase), lo ripristina in uno stack Supabase locale vuoto con `scripts/backup/restore-check.sh` (la stessa prova di TC-281) e scrive un report con l'esito. Script e installazione in `scripts/restore-local/`, passi in `sviluppo/PER-ANDREA.md` (TC-437).
- **Cosa non è nel backup**: la configurazione di Auth (SMTP, indirizzi di redirect, testi delle email), i segreti delle Edge Functions e la pianificazione dei job, se non è nelle migrazioni. Sono descritti in `02` e nelle migrazioni: dopo un ripristino si reimpostano a mano.
- **Ripristino**: nuovo progetto Supabase nella stessa regione; `psql` con i tre file (ruoli, schema, poi i dati con `session_replication_role = replica`), in una sola transazione; deploy di Edge Functions e segreti; script `supabase/scripts/restore-storage.ts` che decifra e ricarica i file da R2 negli stessi percorsi; nuove build di pannello e PWA con il nuovo indirizzo di Supabase. L'indirizzo della PWA non cambia, quindi gli iPhone non devono reinstallarla.
- **Prova**: una volta al mese si ripristina l'ultimo backup su un database locale e si controllano alcuni scontrini e un PDF. La prima prova completa si fa prima del rilascio (T-08).

## GDPR (da preparare prima del rilascio, fuori dal codice)
- Informativa per i dipendenti su posizione, orari e foto degli scontrini.
- Registro dei trattamenti.
- Geolocalizzazione dei lavoratori (art. 4 Statuto dei lavoratori): già verificata, tutto in regola (D-05, 26/11/2026). Conservare il documento che lo attesta insieme all'informativa.
- Diritto di accesso: export dei dati di una persona (query pronta in `supabase/scripts/export_person.sql`).

## Controlli in CI
- Test pgTAP che verificano per ogni tabella: RLS attiva, un operatore non legge i dati di un altro, un operatore non può chiamare RPC admin, `anon` non esegue nessuna funzione, nessuna vista senza `security_invoker`, un utente disattivato non legge niente (TC-51…TC-59).
- `pnpm audit` senza vulnerabilità alte.
- Test pgTAP che verificano che nessuno possa disattivare l'ultimo admin o togliersi il ruolo (`LAST_ADMIN`) e che `profile_directory()` non restituisca telefono ed email.
