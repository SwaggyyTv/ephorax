# 15 · Sicurezza e privacy

## Accesso
- Login con email e password (Supabase Auth). Password minima 10 caratteri.
- **Admin e planner**: autenticazione a due fattori TOTP obbligatoria (Supabase MFA). Il pannello rifiuta una sessione senza livello `aal2`. Le RPC admin controllano `auth.jwt()->>'aal' = 'aal2'`.
- Sessione mobile: refresh token in `expo-secure-store` (non AsyncStorage). Sblocco con Face ID / impronta facoltativo all'apertura (`expo-local-authentication`), da attivare in Altro.
- Disattivare un utente (`active = false`) blocca subito ogni RPC (`assert_active_user`) e revoca le sessioni (Edge Function con service role).

## Dati
- Backend in UE (Supabase eu-central-1). Cifratura in transito (TLS) e a riposo (gestita da Supabase).
- Nomi in codice per clienti e VIP (`projects.code_name`). Il nome reale non entra mai nel sistema.
- Scontrini in bucket **privato**, accesso solo con URL firmati da 10 minuti.
- Posizione salvata solo all'entrata e nell'SOS (vedi `12-offline-e-posizione.md`).
- `SUPABASE_SERVICE_ROLE_KEY` solo nelle Edge Functions e in CI. Mai nei client, mai nel repository.
- Nessun dato personale nei log applicativi e negli strumenti di errore (Sentry facoltativo, con `beforeSend` che toglie email, telefono, coordinate).

## Registro
Ogni azione sensibile scrive in `audit_log` (R-90). Il registro non si modifica e non si cancella (nessuna policy di update/delete, nemmeno per gli admin).

## Conservazione
- Timbrature, pause, posizioni, SOS, chat: 18 mesi (`settings.retention_months`), poi cancellati dal job mensile.
- Spese, scontrini, note spese: **non** cancellati finché il commercialista non conferma il periodo (vedi `16-decisioni-aperte.md`).

## GDPR (da preparare prima del rilascio, fuori dal codice)
- Informativa per i dipendenti su posizione, orari e foto degli scontrini.
- Registro dei trattamenti.
- Valutazione con il consulente sulla geolocalizzazione dei lavoratori (art. 4 Statuto dei lavoratori): può servire un accordo sindacale o un'autorizzazione dell'Ispettorato. **Da verificare prima di usare l'app in produzione.**
- Diritto di accesso: export dei dati di una persona (query pronta in `supabase/scripts/export_person.sql`).

## Controlli in CI
- Test pgTAP che verificano per ogni tabella: RLS attiva, un operatore non legge i dati di un altro, un operatore non può chiamare RPC admin.
- `pnpm audit` senza vulnerabilità alte.
