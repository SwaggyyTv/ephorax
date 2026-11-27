# 03 · Ruoli e permessi

## Modello

Un utente ha **un ruolo di sistema** e, in più, può lavorare sui turni.

| Campo su `profiles` | Valori | Significato |
|---|---|---|
| `system_role` | `admin`, `planner`, `operator` | Cosa può gestire |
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
create function auth_role() returns text      -- system_role dell'utente loggato
create function is_admin() returns boolean    -- auth_role() = 'admin'
create function is_planner() returns boolean  -- auth_role() in ('admin','planner')
create function is_tl_of(p_shift uuid) returns boolean
  -- esiste shift_assignments con shift_id = p_shift, profile_id = auth.uid(), is_team_leader
create function is_on_shift(p_shift uuid) returns boolean
  -- esiste shift_assignments con shift_id = p_shift e profile_id = auth.uid()
create function shares_shift_with(p_profile uuid) returns boolean
  -- auth.uid() e p_profile sono assegnati ad almeno un turno in comune
```

## Matrice dei permessi

✓ = può · — = non può · **TL** = solo sui turni dove è team leader · **Suo** = solo i propri dati

| Azione | Admin | Planner | Operatore | Note |
|---|---|---|---|---|
| Usare il pannello desktop | ✓ | ✓ | — | Login admin rifiuta gli operatori |
| Creare, modificare, rimuovere turni | ✓ | ✓ | — | Anche dal telefono (scheda Pianifica) |
| Forzare un turno con avvisi | ✓ | ✓ | — | Scrive nel registro |
| Vedere tutti i turni | ✓ | ✓ | — | |
| Vedere i propri turni, colleghi, cane | ✓ se lavora | ✓ se lavora | ✓ | |
| Timbrare entrata, pause, uscita | se `works_shifts` | se `works_shifts` | ✓ | Solo sui turni dove è assegnato |
| Aprire il servizio | TL | TL | TL | Prima timbratura del TL |
| Confermare la fine turno di un collega | TL | TL | TL | |
| Risolvere un fuori zona (era sul punto, correggi arrivo) | ✓ | — | TL | |
| Trasferire il ruolo di TL | TL | TL | TL | Solo a chi è in servizio sullo stesso turno |
| Chiudere il servizio per tutti | ✓ | — | TL | |
| Correggere una timbratura (entrata, uscita, flag) | ✓ | — | — | Motivo obbligatorio |
| Chiudere e riaprire il mese | ✓ | — | — | Riapertura con motivo |
| Chiedere ferie | se `works_shifts` | se `works_shifts` | ✓ | |
| Approvare ferie | ✓ | — | — | |
| Chiedere cambio turno | se `works_shifts` | se `works_shifts` | ✓ | Solo turni futuri |
| Accettare cambio turno | ✓ destinatario | ✓ destinatario | ✓ destinatario | |
| Caricare spese, inviare la nota | se `works_shifts` | se `works_shifts` | ✓ | |
| Approvare o rifiutare note spese | ✓ | — | — | |
| Sollecitare l'invio della nota | ✓ | — | — | |
| Vedere scontrini | ✓ tutti | — | Suo | URL firmato |
| Report ore, export | ✓ | ✓ solo ore | — | |
| Export spese | ✓ | — | — | |
| Anagrafiche operatori, certificazioni | ✓ | ✓ | Suo, sola lettura | |
| Cani e binomi, stato del cane | ✓ | ✓ | Suo cane, sola lettura | |
| Progetti, tipi, certificazioni, impostazioni, utenti | ✓ | — | — | |
| Registro attività | ✓ | — | — | |
| Scrivere negli Annunci | ✓ | — | — | Gli altri leggono |
| Scrivere nella chat di progetto | ✓ | ✓ | ✓ se assegnato al progetto | |
| Inviare SOS | ✓ | ✓ | ✓ | |
| Ricevere SOS | ✓ tutti gli admin | — | TL del turno in corso | |

## Policy RLS

Abilita RLS su **tutte** le tabelle. Le scritture di business passano dalle RPC (`security definer`), quindi per molte tabelle le policy di `insert/update/delete` per gli utenti normali **non esistono**.

| Tabella | SELECT | INSERT / UPDATE / DELETE diretti |
|---|---|---|
| `profiles` | admin, planner: tutti. Altri: sé stessi + chi condivide un turno (`shares_shift_with`) | admin: tutto. Planner: update di campi anagrafici, non `system_role`. Utente: update di `phone`, `locale` su sé stesso |
| `operator_certifications` | planner+: tutte. Operatore: le sue | planner+ |
| `certification_types`, `project_types`, `project_type_requirements` | tutti gli autenticati | admin |
| `dogs`, `dog_handlers` | planner+: tutti. Operatore: cani dei suoi turni + il suo cane | planner+ |
| `projects` | tutti gli autenticati (nomi in codice) | admin |
| `shifts` | planner+: tutti. Operatore: quelli dove `is_on_shift` | nessuno: RPC `save_shift`, `delete_shift` |
| `shift_assignments` | planner+: tutte. Operatore: quelle dei suoi turni | nessuno: RPC |
| `time_entries`, `breaks` | admin, planner: tutte. TL: quelle dei suoi turni. Operatore: le sue | nessuno: RPC |
| `leave_requests` | admin, planner: tutte. Operatore: le sue | nessuno: RPC |
| `shift_swaps` | admin: tutte. Operatore: dove è `from` o `to` | nessuno: RPC |
| `expense_reports`, `expenses` | admin: tutte. Operatore: le sue. TL: spese con `shift_id` dei suoi turni (per il report di servizio) | nessuno: RPC |
| `chat_channels` | membri + admin | admin |
| `chat_messages` | membri del canale | insert: membro e (canale non `read_only` oppure admin). Mai update/delete |
| `notifications` | solo le proprie | update solo `read_at` sulle proprie |
| `push_tokens` | solo le proprie | insert/update/delete solo le proprie |
| `sos_events` | admin: tutti. TL: quelli dei suoi turni. Autore: i suoi | nessuno: RPC `send_sos` |
| `audit_log` | admin | nessuno (solo funzioni) |
| `month_closures` | admin, planner | nessuno: RPC |
| `settings` | tutti gli autenticati | admin |

Storage bucket `receipts`:
- percorso: `{profile_id}/{yyyy-mm}/{expense_uuid}.jpg`
- upload: solo se la prima cartella del percorso è `auth.uid()`
- lettura: proprietario o admin
- nessuna lettura pubblica

## Regole di interfaccia legate ai ruoli

- **Login sul pannello admin**: se `system_role = 'operator'`, mostra "Il pannello è riservato agli admin. Usa l'app sul telefono." ed esegui il logout.
- **Sezione admin / operatore** (solo admin con `works_shifts`): selettore in **Altro → Sezione**. Valore salvato in locale (`AsyncStorage`, chiave `ui.section`). Default: `admin`. Non va in alto nella schermata.
- **Le schede in basso dipendono dalla sezione** (vedi `08-schermate-mobile.md`, sezione Navigazione).
- **La gestione del turno** nella scheda turno compare solo a planner+ (gestione turno) e al TL di quel turno (gestione servizio). Gli altri vedono il riquadro "Solo gli admin e il team leader di questo turno possono gestirlo".
