# 01 · Visione e glossario

## Cos'è Ephorax

Ephorax è l'app interna di un'azienda di sicurezza, scorta VIP e unità cinofile (K9). Sostituisce Connecteam. Serve a:

- pianificare i turni di operatori e cani;
- timbrare entrata, pause e uscita in modo verificabile (posizione solo al momento della timbratura, mai tracciamento continuo);
- far gestire il servizio sul posto al team leader;
- raccogliere spese con scontrino e chiuderle in una nota mensile;
- gestire ferie, cambi turno, certificazioni e cani;
- produrre ore e spese per pagare e fatturare.

Dimensione: 12 operatori oggi, circa 20 tra un anno. Solo Italia. Lingue: italiano e inglese.

## Due applicazioni, un backend

| Applicazione | Chi la usa | Dove |
|---|---|---|
| **App mobile** | Operatori, team leader, admin (anche in sezione operatore) | iPhone e Android, telefono personale |
| **Pannello admin** | Solo admin e operation manager | Browser su Windows e Mac |
| **Backend** | — | Supabase, regione UE (Francoforte) |

Operatori e team leader **non** hanno una versione desktop. Il pannello su computer è solo per chi gestisce.

## Fonti di verità

1. Questi documenti (`docs/`).
2. Il mockup interattivo: `Ephorax Mockup.html` nella cartella del progetto. Copia online: https://claude.ai/artifact/Qo3FdCtESZroixan7VzTVv
3. Il canvas di design: https://claude.ai/artifact/WbqZXy4g8U1V9tWEA82NX6

Se documento e mockup non sono d'accordo, **vince il documento**. Se il dubbio resta, scrivilo in `docs/16-decisioni-aperte.md` e chiedi prima di inventare.

## Glossario

Nel codice si usano i nomi inglesi della colonna "Nome nel codice".

| Termine | Nome nel codice | Significato |
|---|---|---|
| Operatore | `profile` con `works_shifts = true` | Persona che lavora sui turni |
| Admin | `system_role = 'admin'` | Gestisce tutto. Può essere anche operatore (`works_shifts = true`) |
| Operation manager | `system_role = 'planner'` | Pianifica turni e gestisce anagrafiche. Non approva ferie e spese |
| Team leader (TL) | `shift_assignments.is_team_leader` | Ruolo **per turno**, non per persona. Apre, gestisce e chiude il servizio |
| Progetto | `project` | Cliente o incarico con nome in codice (es. VIP-A). Ha luogo e raggio di timbratura |
| Tipo di progetto | `project_type` | escort, event, surveillance, training. Definisce i requisiti |
| Turno | `shift` | Un blocco di lavoro su un progetto, con orario previsto e operatori assegnati |
| Turno aperto | `shift.is_open_ended` | Finisce quando il cliente ha finito. La fine indicata è una **durata presunta** |
| Assegnazione | `shift_assignment` | Un operatore su un turno, con cane opzionale e flag TL |
| Servizio | `shift.service_status` | Lo stato operativo del turno: `not_open`, `open`, `closed`. Lo apre il TL timbrando |
| Timbratura | `time_entry` | Entrata e uscita di una persona su un turno. Una sola per persona per turno |
| Pausa | `break` | Intervallo dentro una timbratura. Possono essercene più di una |
| Fuori zona | `time_entry.out_of_zone` | Entrata timbrata oltre il raggio del luogo |
| Richiesta di fine turno | `time_entry.end_requested_at` | L'operatore chiede di finire. Il TL deve confermare |
| Binomio | `dog_handler` | Coppia conduttore + cane |
| Cane personale | `dog.ownership = 'personal'` | Cane di proprietà di un operatore. Segue sempre il proprietario |
| Cane del pool | `dog.ownership = 'pool'` | Cane aziendale, assegnabile a più conduttori |
| Nota spese | `expense_report` | Raccolta mensile delle spese di un operatore. Si invia una volta al mese |
| Spesa | `expense` | Una riga della nota, con scontrino obbligatorio |
| Anticipata per il VIP | `expense.vip_advance` | Spesa da fatturare al cliente. Se falsa, va rimborsata all'operatore |
| Avviso | `conflict` | Problema di pianificazione. **Avvisa, non blocca**. Se forzato, finisce nel registro |
| Registro | `audit_log` | Storico di chi ha fatto cosa: forzature, correzioni, chiusure, cambi |
| Chiusura mese | `month_closure` | Blocca le ore di un mese. Riaprire richiede un motivo |
| SOS | `sos_event` | Allarme con posizione verso TL e admin |

## Principi che non si discutono

1. **Il sistema avvisa, la persona decide.** In pianificazione nessun conflitto blocca il salvataggio. Le forzature finiscono nel registro.
2. **Il cambio turno blocca solo se mancano i requisiti** (certificazioni, K9, cane personale).
3. **Posizione solo al momento della timbratura.** Mai tracciamento in background.
4. **Ogni correzione ha un motivo e un autore**, e finisce nel registro.
5. **Funziona senza rete.** Le timbrature si salvano sul telefono e partono dopo.
6. **Nomi in codice** per clienti e VIP. Mai il nome reale nell'app.
