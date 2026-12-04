# 03 · Ruoli e permessi

## Modello

Un utente ha **un ruolo di sistema** e, in più, può lavorare sui turni.

| Campo su `profiles` | Valori | Significato |
|---|---|---|
| `system_role` | `admin`, `operator` | Cosa può gestire (il ruolo planner / operation manager è stato tolto, D-08) |
| `works_shifts` | `true` / `false` | Se può essere assegnato ai turni e timbrare. Sempre `true` per `operator` |

Il **team leader** non è un ruolo di sistema: è `shift_assignments.is_team_leader = true` su un turno preciso. Vale solo per quel turno.

Esempi dal mockup:
- Massimiliano: `admin`, `works_shifts = true` (admin e operatore).
- Sara Marini: `admin`, `works_shifts = true`.
- Giulia Bianchi: `operator`, team leader su VIP-A.
- Davide Ricci: `operator`, K9.

Nessun nome è scritto nel codice. Mai `if (name === 'Massimiliano')`.

## Funzioni SQL di supporto

Da creare in `0002_rls.sql`. Tutte `stable security definer`, `search_path = public`.

```sql
create function auth_role() returns text      -- system_role dell'utente loggato, NULL se profiles.active = false
create function is_active_user() returns boolean -- profilo esistente e active = true
create function is_mfa() returns boolean      -- coalesce(auth.jwt()->>'aal','') = 'aal2'
create function is_admin() returns boolean    -- auth_role() = 'admin' and is_mfa()
create function is_tl_of(p_shift uuid) returns boolean
  -- esiste shift_assignments con shift_id = p_shift, profile_id = auth.uid(), is_team_leader
create function is_on_shift(p_shift uuid) returns boolean
  -- esiste shift_assignments con shift_id = p_shift e profile_id = auth.uid()
create function shares_shift_with(p_profile uuid) returns boolean
  -- auth.uid() e p_profile sono assegnati ad almeno un turno in comune (non rimosso)
create function can_see_shift(p_shift uuid) returns boolean
  -- is_admin() or is_on_shift(p_shift) or esiste uno shift_swaps pending con to_profile = auth.uid()
create function is_channel_member(p_channel uuid) returns boolean
  -- Annunci: ogni utente attivo. Canale K9: is_k9 o admin.
  -- Progetto: admin, oppure assegnato a un turno non rimosso del progetto che finisce da meno di 30 giorni o è futuro (D-19)
```

Regole per tutte le funzioni di supporto e per le policy:
- `auth_role()` restituisce NULL per un profilo non attivo: un utente disattivato non legge più niente anche se il suo JWT è ancora valido (fino a 1 ora). Ogni policy di SELECT parte da `is_active_user()`.
- `is_admin()` richiede la sessione `aal2` (MFA, vedi `15-sicurezza-e-privacy.md`). Senza MFA un admin vale come operatore: vede e fa solo quello che fa un operatore.
- Nelle policy chiamale come `(select is_admin())`, così Postgres le valuta una volta per query e non per ogni riga.

## Matrice dei permessi

✓ = può · — = non può · **TL** = solo sui turni dove è team leader · **Suo** = solo i propri dati

| Azione | Admin | Operatore | Note |
|---|---|---|---|
| Usare il pannello desktop | ✓ | — | Login admin rifiuta gli operatori |
| Creare, modificare, rimuovere turni | ✓ | — | Anche dal telefono (scheda Pianifica) |
| Forzare un turno con avvisi | ✓ | — | Scrive nel registro |
| Vedere tutti i turni | ✓ | — | |
| Vedere i propri turni, colleghi, cane | ✓ se lavora | ✓ | |
| Timbrare entrata, pause, uscita | se `works_shifts` | ✓ | Solo sui turni dove è assegnato |
| Aprire il servizio | TL | TL | Prima timbratura del TL |
| Confermare la fine turno di un collega | ✓ | TL | Admin sempre (R-30, fallback se il TL non è in servizio) |
| Risolvere un fuori zona (era sul punto, correggi arrivo) | ✓ | TL | Mai sul proprio fuori zona: quello lo risolve solo un admin (R-36) |
| Trasferire il ruolo di TL | TL | TL | Solo a chi è in servizio sullo stesso turno e non ha una richiesta di fine turno in attesa (R-31) |
| Chiudere il servizio per tutti | ✓ | TL | |
| Correggere una timbratura (entrata, uscita, flag) | ✓ | — | Motivo obbligatorio. Sulla propria: vedi D-17 |
| Chiudere e riaprire il mese | ✓ | — | Riapertura con motivo |
| Chiedere ferie | se `works_shifts` | ✓ | |
| Approvare ferie | ✓ | — | Non le proprie (D-17) |
| Annullare ferie già approvate | ✓ | — | Motivo obbligatorio, notifica all'operatore (R-52, D-16). Non le proprie (D-17) |
| Chiedere cambio turno | se `works_shifts` | ✓ | Solo turni futuri |
| Accettare cambio turno | ✓ destinatario | ✓ destinatario | |
| Caricare spese, inviare la nota | se `works_shifts` | ✓ | |
| Approvare o rifiutare note spese | ✓ | — | Non la propria (D-17) |
| Vedere scontrini | ✓ tutti | Suo | URL firmato creato dal client con la Storage API (policy del bucket) |
| Report ore, export | ✓ | — | |
| Export spese | ✓ | — | |
| Anagrafiche operatori, certificazioni | ✓ | Suo, sola lettura | Ogni modifica va nel registro (trigger di audit) |
| Cani e binomi, stato del cane | ✓ | Suo cane, sola lettura | |
| Progetti, tipi, certificazioni, impostazioni, utenti | ✓ | — | |
| Disattivare un utente, togliere il ruolo admin | ✓ | — | Mai su sé stessi, mai sull'ultimo admin attivo (`LAST_ADMIN`, `15`) |
| Azzerare l'MFA di un admin che ha perso il telefono | ✓ | — | Mai il proprio; Edge Function `reset-mfa`, nel registro |
| Registro attività | ✓ | — | |
| Scrivere negli Annunci | ✓ | — | Gli altri leggono |
| Leggere e scrivere nella chat di progetto | ✓ | ✓ se membro (`is_channel_member`) | |
| Inviare SOS | ✓ | ✓ | |
| Ricevere SOS | ✓ tutti gli admin | TL del turno in corso | |
| Chiudere un SOS al posto di chi l'ha mandato (con motivo) | ✓ | TL del turno | `resolve_sos`, dalla schermata M-22b; chi l'ha mandato chiude il proprio (D-69 S-6) |
| Scrivere o completare il report di un SOS | ✓ | chi l'ha accettato per primo | `report_sos`, a SOS chiuso (D-69 S-6) |

## Policy RLS

Abilita RLS su **tutte** le tabelle. Le scritture di business passano dalle RPC (`security definer`), quindi per molte tabelle le policy di `insert/update/delete` per gli utenti normali **non esistono**.

Tutte le policy di SELECT includono `is_active_user()`. RLS non limita le **colonne**: dove una tabella permette update solo di alcuni campi, si usa `revoke update ... ; grant update (colonne) ...` oppure un trigger di guardia, come indicato.

| Tabella | SELECT | INSERT / UPDATE / DELETE diretti |
|---|---|---|
| `profiles` | admin: tutti. Altri: sé stessi + chi condivide un turno (`shares_shift_with`) | admin: tutto. Utente: solo `phone`, `locale` su sé stesso. Trigger `guard_profile_update` (before update): se non `is_admin()`, rifiuta ogni cambio diverso da `phone` e `locale` |
| funzione `profile_directory()` (`stable security definer`, restituisce `id`, `full_name`, `is_k9`, `works_shifts`, `active` di tutti i profili) | ogni utente attivo (`is_active_user()`, altrimenti nessuna riga) | nessuno. Serve per i nomi in chat (anche di chi è stato disattivato), Annunci, candidati al cambio. Niente telefono né email. **Non è una vista**: una vista `security_invoker` applicherebbe la RLS di `profiles` e mostrerebbe solo sé stessi e i colleghi di turno |
| `operator_certifications` | admin: tutte. Operatore: le sue | admin |
| `certification_types`, `project_types`, `project_type_requirements` | tutti gli autenticati | admin |
| `dogs`, `dog_handlers` | admin: tutti. Operatore: cani dei suoi turni + il suo cane | admin |
| `projects` | admin: tutti. Operatore: i progetti dei turni che può vedere (`can_see_shift`) e dei suoi turni degli ultimi 31 giorni (per R-72). Luoghi e coordinate dei VIP non vanno a chi non ci lavora | admin |
| `shifts` | admin: tutti. Operatore: `can_see_shift(id) and deleted_at is null` (include il turno di un cambio che gli è stato chiesto) | nessuno: RPC `save_shift`, `delete_shift` |
| `shift_assignments` | admin: tutte. Operatore: quelle dei turni che può vedere | nessuno: RPC |
| `time_entries`, `breaks` | admin: tutte. TL: quelle dei suoi turni. Operatore: le sue. (`breaks` ha `shift_id` e `profile_id` copiati, così la policy non fa join) | nessuno: RPC |
| `leave_requests` | admin: tutte. Operatore: le sue | nessuno: RPC |
| `shift_swaps` | admin: tutte. Operatore: dove è `from` o `to` | nessuno: RPC |
| `expense_reports`, `expenses` | Operatore: le sue. Admin: tutte tranne le bozze. TL: spese non in bozza con `shift_id` dei suoi turni (per il report di servizio). Le bozze le vede solo chi le fa (D-68) | nessuno: RPC |
| `chat_channels` | `is_channel_member(id)` | admin |
| `chat_members` (solo stato di lettura) | le proprie righe | nessuno: RPC `mark_channel_read` |
| `chat_messages` | `is_channel_member(channel_id)` | insert: `author_id = auth.uid()` e `is_channel_member` e (canale non `read_only` oppure admin). Mai update/delete |
| `notifications` | solo le proprie | nessuno: RPC `mark_notifications_read` |
| `push_tokens` | solo le proprie | nessuno: RPC `register_push_token` / `unregister_push_token` (un token passa da un utente all'altro quando sullo stesso telefono entra un'altra persona) |
| `client_ops` | nessuno | nessuno (solo funzioni) |
| `sos_events` | admin: tutti. TL: quelli dei suoi turni. Autore: i suoi | nessuno: RPC `send_sos` |
| `audit_log` | admin | nessuno (solo funzioni) |
| cronologia del turno | RPC `shift_history(p_shift_id)` con `can_see_shift`: restituisce solo data, azione e testo, mai `before`/`after` | — |
| `month_closures` | admin | nessuno: RPC |
| `settings` | tutti gli autenticati | admin |

Storage bucket `receipts`:
- percorso: `{profile_id}/{yyyy-mm}/{expense_uuid}.jpg`
- upload (insert): solo se la prima cartella del percorso è `auth.uid()`, nome file = uuid + `.jpg`, tipo `image/jpeg`, massimo 2 MB. **Niente `upsert`**
- update: nessuno. Uno scontrino caricato non si sovrascrive (altrimenti si potrebbe cambiare la foto di una spesa già approvata)
- delete: il proprietario, solo se nessuna riga di `expenses` punta più a quel percorso (il client cancella il file dopo `delete_expense`, oppure un file orfano mai collegato)
- lettura: proprietario o admin. L'URL firmato (600 s) lo crea il client con `createSignedUrl`: la policy di lettura decide chi può
- nessuna lettura pubblica

Storage bucket `archives` (PDF di R-78): privato, percorso `{yyyy-mm}/{profile_id}.pdf`, lettura solo admin, scrittura solo dalla Edge Function `archive-expense-report` e cancellazione solo da `purge-receipts` (service role). Il backup notturno legge entrambi i bucket con la service role (`02`, Rilascio). Tabella `storage_usage`: lettura admin, scrittura solo dal job.

## Regole trasversali

- **Nessuno decide su sé stesso** (D-17). Le regole sono due:
  - un admin non approva o annulla le proprie ferie, non decide la propria nota spese e non corregge la propria timbratura **se esiste un altro admin attivo** (`SELF_DECISION`). Se è l'unico admin attivo, l'azione è permessa e il registro la segna come `self_decision`;
  - un TL non risolve **mai** il proprio fuori zona: lo risolve un admin (R-36). Se il TL è anche admin, per lui vale la regola di sopra.
- **Su sé stessi mai, nemmeno da unico admin**: disattivarsi, togliersi il ruolo admin, azzerare il proprio MFA. Un admin che si blocca da solo non ha nessuno che lo sblocchi (`15`).
- **Le viste non aggirano RLS**: in Supabase una vista normale gira con i permessi del proprietario. Ogni vista esposta ai client va creata `with (security_invoker = true)`, oppure sostituita da una funzione che controlla i permessi.

## Regole di interfaccia legate ai ruoli

- **Login sul pannello admin**: se `system_role = 'operator'`, mostra "Il pannello è riservato agli admin. Usa l'app sul telefono." ed esegui il logout.
- **MFA anche sul telefono per gli admin**: le funzioni admin richiedono `aal2` (vedi sopra), quindi l'app chiede il codice TOTP la prima volta che un admin entra nella sezione admin (M-01b). Senza codice l'app resta nella sezione operatore. Un admin **senza** `works_shifts` non ha una sezione operatore: dopo il login va subito a M-01b e, senza codice, può solo uscire.
- **Sezione admin / operatore** (admin con `works_shifts`): selettore in **Altro → Sezione**. Valore salvato in locale (`AsyncStorage`, chiave `ui.section`). Default: `admin`. Non va in alto nella schermata. Il selettore cambia solo l'interfaccia: i permessi li decide sempre il server.
- **Le schede in basso dipendono dalla sezione** (vedi `08-schermate-mobile.md`, sezione Navigazione).
- **La gestione del turno** nella scheda turno compare solo agli admin (gestione turno) e al TL di quel turno (gestione servizio). Gli altri vedono il riquadro "Solo gli admin e il team leader di questo turno possono gestirlo".
