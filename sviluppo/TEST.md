# Test di Ephorax

Generato da `sviluppo/catalogo-test.mjs` con `node scripts/catalogo.mjs md`. Non modificare a mano.

Totale: 377 test (357 automatici, 20 manuali). Con accesso esterno (fuori dal gate finché non arriva): 11.

Tipi: `unit` Vitest · `pgTAP` database · `integ` RPC via supabase-js · `edge` Edge Functions (Deno) · `e2e-admin` Playwright sul pannello · `e2e-mobile` Maestro su Android · `pwa` Playwright WebKit sull'export web · `build` controllo su build e configurazione · `ci` passo di CI · `manuale` in `PER-ANDREA.md`.

## T-01

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-200 | ci | lint e typecheck passano | 14 T-01 | `.github/workflows/ci.yml` |  |
| TC-201 | build | build statica del pannello | 14 T-01, 02 Stack | `scripts/checks/t01-build.test.ts` |  |
| TC-202 | build | export web della PWA | 14 T-01, 02 Target iPhone | `scripts/checks/t01-build.test.ts` |  |
| TC-254 | unit | ESLint vieta dangerouslySetInnerHTML e colori scritti a mano | 15 Dati, 10 Colori, CLAUDE.md | `scripts/checks/t01-eslint.test.ts` |  |
| TC-425 | ci | pnpm audit senza vulnerabilità alte | 15 Controlli in CI | `.github/workflows/ci.yml` |  |

## T-02

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-203 | pgTAP | tutte le tabelle e le colonne di 04 esistono | 04 SQL | `supabase/tests/t02-schema.test.sql` |  |
| TC-204 | pgTAP | enum con i valori di 04 | 04 enum | `supabase/tests/t02-schema.test.sql` |  |
| TC-205 | pgTAP | valori iniziali | 04 Valori iniziali | `supabase/tests/t02-schema.test.sql` |  |
| TC-206 | pgTAP | app_now() legge app.now solo con app.test_mode | 07 regola 7, 13, 15 | `supabase/tests/t02-app-now.test.sql` |  |
| TC-207 | ci | db:types produce db.types.ts | 14 T-02 | `scripts/checks/t02-types.test.ts` |  |
| TC-208 | pgTAP | check_cert_expiry | 04 Trigger check_cert_expiry | `supabase/tests/t02-triggers.test.sql` |  |
| TC-209 | pgTAP | sync_is_k9 e cane personale al pool | 04 sync_is_k9, 05 R-81 | `supabase/tests/t02-triggers.test.sql` |  |
| TC-210 | pgTAP | fill_break_refs copia turno e persona | 04 fill_break_refs | `supabase/tests/t02-triggers.test.sql` |  |
| TC-105 | pgTAP | dog_handlers di Max con Davide rifiutato (D-07) | 13 | `supabase/tests/t02-triggers.test.sql` |  |
| TC-211 | pgTAP | cane che diventa personale chiude i binomi con altri | 04 personal_dog_handler, D-07 | `supabase/tests/t02-triggers.test.sql` |  |
| TC-212 | pgTAP | vincoli e indici unici | 04 vincoli e indici | `supabase/tests/t02-constraints.test.sql` |  |
| TC-213 | pgTAP | updated_at si aggiorna | 04 touch_updated_at | `supabase/tests/t02-triggers.test.sql` |  |
| TC-214 | pgTAP | estensioni pgcrypto, pg_cron, pg_net | 04 estensioni | `supabase/tests/t02-schema.test.sql` |  |

## T-03

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-20 | pgTAP | Davide legge solo le sue time_entries | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-21 | pgTAP | Giulia TL di s3 vede tutte le time_entries di s3 | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-22 | pgTAP | operatore save_shift → FORBIDDEN | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-49 | pgTAP | utente disattivato, qualsiasi RPC → NOT_AUTHENTICATED | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-51 | pgTAP | Luca non cambia works_shifts / is_k9 su sé stesso | 13 | `supabase/tests/t03-profiles.test.sql` |  |
| TC-52 | pgTAP | operatore non cambia system_role / active; phone e locale passano | 13 | `supabase/tests/t03-profiles.test.sql` |  |
| TC-53 | pgTAP | disattivato con JWT valido non legge shifts e time_entries | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-54 | pgTAP | admin aal1: save_shift, decide_leave → FORBIDDEN | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-55 | pgTAP | anon non esegue nessuna RPC | 13 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-56 | pgTAP | Luca non scrive in chat con author_id di Giulia | 13 | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-57 | pgTAP | Davide non vede VIP-B | 13 | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-58 | pgTAP | Davide: audit_log vuoto; shift_history(s3) senza before/after | 13 | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-59 | pgTAP | scontrino di spesa inviata: upload stesso percorso e delete rifiutati | 13 | `supabase/tests/t03-storage.test.sql` |  |
| TC-118 | pgTAP | profile_directory(): tutti i profili, niente telefono né email | 13 | `supabase/tests/t03-profiles.test.sql` |  |
| TC-215 | pgTAP | RLS attiva su ogni tabella | 03 Policy RLS, 15 Controlli in CI, 14 T-03 | `supabase/tests/t03-catalog.test.sql` |  |
| TC-216 | pgTAP | nessuna funzione di public eseguibile da anon; interne non esposte | 07, 14 T-03, 15 | `supabase/tests/t03-catalog.test.sql` |  |
| TC-217 | pgTAP | ogni vista con security_invoker | 02 Convenzioni, 03, 15 | `supabase/tests/t03-catalog.test.sql` |  |
| TC-218 | pgTAP | funzioni di supporto | 03 Funzioni SQL di supporto | `supabase/tests/t03-helpers.test.sql` |  |
| TC-219 | pgTAP | profiles: sé stessi e colleghi di turno | 03 profiles | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-220 | pgTAP | certificazioni e cataloghi | 03 operator_certifications e cataloghi | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-221 | pgTAP | cani dei propri turni e il proprio | 03 dogs | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-222 | pgTAP | turni visibili con can_see_shift | 03 shifts, shift_assignments | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-223 | pgTAP | pause: le proprie, TL quelle dei suoi turni | 03 breaks | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-224 | pgTAP | ferie e cambi propri | 03 leave_requests, shift_swaps | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-225 | pgTAP | spese proprie e del servizio per il TL | 03 expense_reports, expenses | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-226 | pgTAP | chat: membri, Annunci in sola lettura, niente update/delete | 03 chat | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-227 | pgTAP | notifiche e token propri, client_ops nessuno | 03 notifications, push_tokens, client_ops | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-228 | pgTAP | SOS: admin, TL del turno, autore | 03 sos_events | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-229 | pgTAP | audit_log, month_closures, storage_usage solo admin; registro immutabile | 03, 15 Registro | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-230 | pgTAP | settings: lettura per tutti, scrittura admin | 03 settings | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-231 | pgTAP | niente scritture dirette sulle tabelle di business | 02 Flusso dei dati, 03, CLAUDE.md | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-232 | pgTAP | anagrafiche scritte solo da admin aal2 | 03 matrice: Anagrafiche, Progetti | `supabase/tests/t03-rls-tables.test.sql` |  |
| TC-233 | pgTAP | upload scontrini: percorso, nome, tipo, dimensione | 03 Storage receipts | `supabase/tests/t03-storage.test.sql` |  |
| TC-234 | pgTAP | lettura e cancellazione scontrini | 03 Storage receipts | `supabase/tests/t03-storage.test.sql` |  |
| TC-235 | pgTAP | bucket archives solo admin in lettura | 03 Storage archives | `supabase/tests/t03-storage.test.sql` |  |
| TC-236 | pgTAP | utente Auth senza profilo → NOT_AUTHENTICATED | 07 regola 1 | `supabase/tests/t03-rls-core.test.sql` |  |
| TC-424 | build | config Auth: password min 10, MFA TOTP attiva | 15 Accesso | `scripts/checks/t03-auth-config.test.ts` |  |
| TC-436 | pgTAP | nome mostrato, nome e cognome, nome in codice | 04 profiles, D-64.2 | `supabase/tests/t03-profiles.test.sql` |  |

## T-04

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-237 | pgTAP | numeri del seed | 04 Dati di esempio, 14 T-04 | `supabase/tests/t04-seed.test.sql` |  |
| TC-238 | pgTAP | correzioni del seed su note e spese | 04 Correzioni rispetto al mockup | `supabase/tests/t04-seed.test.sql` |  |
| TC-239 | pgTAP | turni e timbrature come nel mockup | 04, mockup seed() | `supabase/tests/t04-seed.test.sql` |  |
| TC-240 | integ | password del seed fuori dal repository | 04 Password di test, sviluppo/RISPOSTE B3 | `supabase/tests-integ/t04-seed-login.test.ts` |  |

## T-05

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-01 | unit | workMinutes 07:28–19:41 con pausa 30 min → 703 | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-02 | unit | workMinutes con pausa aperta conta fino a 13:00 | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-03 | unit | inZone 160/150/20 → in zona | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-04 | unit | inZone 220/150/200 → fuori zona | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-05 | unit | conflicts overlap Luca | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-06 | unit | conflicts rest | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-07 | unit | conflicts cert_expiring info non contato | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-08 | unit | conflicts dog_owned_by_other | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-09 | unit | conflicts k9_without_dog | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-10 | unit | formattazione 11 h 43, 11:43, 38,50 € | 13, 05 R-02, R-04 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-241 | unit | breakMinutes | 05 R-03 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-242 | unit | haversine | 05 R-22 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-243 | unit | posizione assente o simulata = fuori zona | 05 R-22 | `packages/shared/src/__tests__/t05-rules.test.ts` |  |
| TC-244 | unit | conflicts leave | 05 R-11 leave | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-245 | unit | conflicts cert_missing | 05 R-11 cert_missing | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-246 | unit | conflicts cert_expired | 05 R-11 cert_expired | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-247 | unit | conflicts not_k9, dog_unavailable, dog_overlap | 05 R-11 cani | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-248 | unit | turni rimossi e turno stesso esclusi; info non contate | 05 R-11 | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-249 | unit | testi degli avvisi da it.json | 05 R-11 Testo (it) | `packages/shared/src/__tests__/t05-conflicts.test.ts` |  |
| TC-250 | unit | date e ore in Europe/Rome | 02 Convenzioni, 05 R-01 | `packages/shared/src/__tests__/t05-format.test.ts` |  |
| TC-251 | unit | it.json completo, niente en.json | 07 Codici di errore, 11, D-13 | `packages/shared/src/__tests__/t05-i18n.test.ts` |  |
| TC-252 | unit | token come in 10 | 10 | `packages/tokens/src/__tests__/t05-tokens.test.ts` |  |
| TC-253 | unit | uno schema zod per ogni RPC con gli stessi parametri | 07 (zod) | `packages/shared/src/__tests__/t05-schemas.test.ts` |  |

## T-06

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-70 | e2e-mobile+pwa | admin sezione operatore → schede da operatore | 13 | `apps/mobile/e2e/maestro/t06-tc70-sezione.yaml · apps/mobile/e2e/pwa/t06-navigazione.spec.ts` |  |
| TC-255 | e2e-mobile+pwa | schede dell'operatore | 08 Navigazione, 14 T-06 | `apps/mobile/e2e/maestro/t06-tc255-schede.yaml · apps/mobile/e2e/pwa/t06-navigazione.spec.ts` |  |
| TC-256 | e2e-mobile+pwa | schede del TL del turno corrente | 08 Navigazione | `apps/mobile/e2e/maestro/t06-tc256-tl.yaml · apps/mobile/e2e/pwa/t06-navigazione.spec.ts` |  |
| TC-257 | pwa | admin: codice MFA prima della sezione admin | 08 M-01b, 03 | `apps/mobile/e2e/pwa/t06-mfa.spec.ts` |  |
| TC-258 | pwa | M-01 credenziali sbagliate | 08 M-01 | `apps/mobile/e2e/pwa/t06-login.spec.ts` |  |
| TC-259 | pwa | M-00 installazione | 08 M-00 | `apps/mobile/e2e/pwa/t06-install.spec.ts` |  |
| TC-260 | build | manifest e service worker della PWA | 02 Target iPhone, 11 | `scripts/checks/t06-pwa.test.ts` |  |
| TC-261 | pwa | PWA: uscita dopo 30 giorni senza aprirla | 15 Accesso, 08 Avvio | `apps/mobile/e2e/pwa/t06-login.spec.ts` |  |
| TC-263 | pwa | tema scuro dal sistema | 10 Tema | `apps/mobile/e2e/pwa/t06-navigazione.spec.ts` |  |
| TC-426 | unit | sessione: secure-store su Android, storage del browser sul web | 15 Sessione mobile | `apps/mobile/src/__tests__/t06-session.test.ts` |  |

## T-07

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-80 | e2e-admin | login operatore → "riservato agli admin" e logout | 13 | `apps/admin/e2e/t07-login.spec.ts` |  |
| TC-265 | e2e-admin | admin entra e vede tutte le voci | 09 Struttura comune, 14 T-07 | `apps/admin/e2e/t07-login.spec.ts` |  |
| TC-266 | e2e-admin | primo accesso admin: configurazione TOTP con QR | 09 A-01, 15 | `apps/admin/e2e/t07-mfa.spec.ts` |  |
| TC-267 | e2e-admin | sessione aal1 su azione che cambia dati | 09 Struttura comune | `apps/admin/e2e/t07-mfa.spec.ts` |  |
| TC-268 | build | pannello senza codice server | 02, D-26, 14 T-07 | `scripts/checks/t07-static.test.ts` |  |
| TC-269 | build | wrangler: Worker di soli asset con i nomi di D-24 | 02 Ambienti, D-24 | `scripts/checks/t07-static.test.ts` |  |
| TC-270 | build | _headers con le intestazioni di sicurezza | 15 Dati (intestazioni) | `scripts/checks/t07-static.test.ts` |  |
| TC-271 | e2e-admin | preview statica: intestazioni presenti e nessun errore CSP | 13 Prima del rilascio, 14 T-07 | `apps/admin/e2e/t07-headers.spec.ts` |  |
| TC-272 | build | nessun segreto nei build statici | 15 Dati, 02 Variabili | `scripts/checks/t07-secrets.test.ts` |  |
| TC-273 | e2e-admin | admin entra su ephorax-admin-staging.k9pro.workers.dev | 14 T-07 | `apps/admin/e2e/t07-staging.spec.ts` | cloudflare,supabase-staging |
| TC-274 | e2e-admin | menu a scomparsa sotto 1024 px | 09 Struttura comune | `apps/admin/e2e/t07-login.spec.ts` |  |

## T-08

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-275 | edge | Web Push con VAPID nel runtime Deno | 02 Notifiche push, 14 T-08 punto 1 | `supabase/functions/_tests/t08-webpush.test.ts` |  |
| TC-276 | edge | PDF di 30 scontrini da 1600 px con pdf-lib | 02 Limiti, 14 T-08 punto 3 | `supabase/functions/_tests/t08-pdf.test.ts` |  |
| TC-277 | manuale | PWA su iPhone reale: push e tocco che apre /turni/{id} | 14 T-08 punto 1 | `sviluppo/PER-ANDREA.md` | iphone |
| TC-278 | manuale | APK con push via Expo e FCM | 14 T-08 punto 2 | `sviluppo/PER-ANDREA.md` | android,expo,firebase |
| TC-279 | e2e-admin | pannello su Workers: intestazioni (curl -I) e nessun errore CSP | 14 T-08 punto 4 | `apps/admin/e2e/t08-workers.spec.ts` | cloudflare |
| TC-280 | manuale | invito e reset da Aruba a Gmail e Outlook, non nello spam | 14 T-08 punto 5 | `sviluppo/PER-ANDREA.md` | smtp |
| TC-281 | ci | backup completo e ripristino su progetto vuoto | 14 T-08 punto 6 | `.github/workflows/backup.yml` | r2,supabase-staging |
| TC-437 | build | prova di ripristino mensile sul PC di Andrea | 15 Backup e ripristino, D-70 | `scripts/checks/t08-restore-local.test.ts` |  |

## T-10

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-113 | pgTAP | settings.retention_months → master.updated con entity_id testuale | 13 | `supabase/tests/t10-audit.test.sql` |  |
| TC-115 | pgTAP+edge | Sara unica admin: set-user-active su sé e system_role → LAST_ADMIN | 13 | `supabase/tests/t10-last-admin.test.sql · supabase/functions/_tests/t10-users.test.ts` |  |
| TC-89c | e2e-admin | /operatori/scheda?id={Luca} aperto direttamente | 13 | `apps/admin/e2e/t10-operatori.spec.ts` |  |
| TC-282 | edge | invite-user | 07 invite-user | `supabase/functions/_tests/t10-users.test.ts` |  |
| TC-283 | edge | set-user-active | 07 set-user-active | `supabase/functions/_tests/t10-users.test.ts` |  |
| TC-284 | edge | reset-mfa | 07 reset-mfa, 15 | `supabase/functions/_tests/t10-users.test.ts` |  |
| TC-285 | pgTAP | audit_master_data sulle anagrafiche | 04 audit_master_data, 05 R-90 | `supabase/tests/t10-audit.test.sql` |  |
| TC-286 | pgTAP | guard_profile_update: admin e su sé stessi | 04 guard_profile_update, 15 | `supabase/tests/t10-last-admin.test.sql` |  |
| TC-287 | e2e-admin | crea, modifica, disattiva un operatore | 09 A-05, A-06, 14 T-10 | `apps/admin/e2e/t10-operatori.spec.ts` |  |
| TC-288 | unit | stato chip certificazione | 09 A-05, 08 M-20 | `packages/shared/src/__tests__/t10-cert-status.test.ts` |  |
| TC-289 | e2e-admin | Impostazioni → Utenti | 09 A-13 Utenti, A-06 | `apps/admin/e2e/t10-utenti.spec.ts` |  |
| TC-290 | pwa | M-28 operatori dal telefono | 08 M-28 | `apps/mobile/e2e/pwa/t10-operatori.spec.ts` |  |
| TC-422 | pwa | M-20 certificazioni | 08 M-20 | `apps/mobile/e2e/pwa/t10-certificazioni.spec.ts` |  |

## T-11

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-87 | e2e-admin | Zeus infortunato → avviso turni → "!" nel calendario | 13 | `apps/admin/e2e/t11-cani.spec.ts` |  |
| TC-291 | pgTAP | set_dog_status | 05 R-80, 07 set_dog_status | `supabase/tests/t11-dogs.test.sql` |  |
| TC-292 | e2e-admin | A-07 cani e binomi | 09 A-07, 05 R-81, 14 T-11 | `apps/admin/e2e/t11-cani.spec.ts` |  |

## T-12

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-293 | pgTAP | nuovo progetto crea il canale | 04 Canali chat, 14 T-12 | `supabase/tests/t12-projects.test.sql` |  |
| TC-294 | e2e-admin | mappa Leaflet del progetto | 09 A-13 Progetti, D-25, 14 T-12 | `apps/admin/e2e/t12-progetti.spec.ts` |  |
| TC-295 | e2e-admin | tipi, certificazioni, parametri | 09 A-13, 05 R-90 | `apps/admin/e2e/t12-impostazioni.spec.ts` |  |
| TC-428 | e2e-admin | giorno del riepilogo delle scadenze in Parametri | 09 A-13, D-59 | `apps/admin/e2e/t12-impostazioni.spec.ts` |  |

## T-13

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-39 | pgTAP | save_shift con avvisi senza force → CONFLICTS | 13, 05 R-10 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-40 | pgTAP | save_shift con force → shift.forced | 13, 05 R-10 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-98 | pgTAP | secondo salvataggio con updated_at vecchio → STALE | 13 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-99 | pgTAP | togliere Luca da s3 → ASSIGNMENT_HAS_ENTRY | 13 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-296 | integ | fn_conflicts SQL = conflicts() TS su 10 casi | 05 R-11, 14 T-13 | `supabase/tests-integ/t13-conflicts-parity.test.ts` |  |
| TC-297 | pgTAP | check_conflicts | 07 check_conflicts | `supabase/tests/t13-conflicts.test.sql` |  |
| TC-298 | pgTAP | validazioni di save_shift | 07 save_shift, 05 R-13 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-299 | pgTAP | team leader del turno | 05 R-13 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-300 | pgTAP | turno aperto e training | 05 R-14, R-15 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-301 | pgTAP | rimozione e vincoli sulle modifiche | 05 R-16 | `supabase/tests/t13-delete-shift.test.sql` |  |
| TC-302 | pgTAP | notifiche di pianificazione | 05 R-17, R-90 | `supabase/tests/t13-save-shift.test.sql` |  |
| TC-303 | unit | cane personale preselezionato | 05 R-12 | `packages/shared/src/__tests__/t13-editor.test.ts` |  |

## T-14

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-81 | e2e-admin | Nuovo turno con Luca sovrapposto → Salva comunque → registro | 13 | `apps/admin/e2e/t14-calendario.spec.ts` |  |
| TC-82 | e2e-admin | Settimana → VIP-A giovedì → pannello con transizioni | 13 | `apps/admin/e2e/t14-calendario.spec.ts` |  |
| TC-304 | e2e-admin | vista Per operatore | 09 A-02 Per operatore | `apps/admin/e2e/t14-calendario.spec.ts` |  |
| TC-305 | e2e-admin | vista Settimana e turni oltre la mezzanotte | 09 A-02 Settimana, 14 T-14 | `apps/admin/e2e/t14-calendario.spec.ts` |  |
| TC-306 | unit | corsie per eventi sovrapposti | 09 A-02 (layoutDay) | `apps/admin/src/__tests__/t14-layout.test.ts` |  |
| TC-307 | e2e-admin | editor: forzatura, STALE, scorciatoie | 09 A-04, Struttura comune | `apps/admin/e2e/t14-editor.spec.ts` |  |

## T-15

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-308 | pwa | admin crea un turno dal telefono con avvisi | 08 M-23, M-24, 14 T-15 | `apps/mobile/e2e/pwa/t15-pianifica.spec.ts` |  |
| TC-309 | pwa | operatore vede il turno e la scheda | 08 M-02, M-03 | `apps/mobile/e2e/pwa/t15-turni.spec.ts` |  |
| TC-310 | pwa | gestione solo a chi può | 08 M-03 Gestione, 03 | `apps/mobile/e2e/pwa/t15-turni.spec.ts` |  |
| TC-311 | unit | link Apri in Mappe | 08 M-03, D-25 | `apps/mobile/src/__tests__/t15-maps.test.ts` |  |

## T-16

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-23 | pgTAP | punch_in su s4 non aperto, Luca non TL → SERVICE_NOT_OPEN | 13 | `supabase/tests/t16-punch.test.sql` |  |
| TC-24 | pgTAP | Giulia TL apre s4, notifica service_opened | 13 | `supabase/tests/t16-punch.test.sql` |  |
| TC-27 | pgTAP | fuori zona online senza conferma → VALIDATION out_of_zone | 13 | `supabase/tests/t16-punch.test.sql` |  |
| TC-28 | pgTAP | fuori zona confermato, notifica al TL | 13 | `supabase/tests/t16-punch.test.sql` |  |
| TC-102 | pgTAP | Marco con timbratura aperta, punch_in su un altro turno → INVALID_STATE | 13 | `supabase/tests/t16-punch.test.sql` |  |
| TC-312 | pgTAP | turno corrente e NO_CURRENT_SHIFT | 05 R-20 | `supabase/tests/t16-punch.test.sql` |  |
| TC-313 | pgTAP | seconda entrata → ALREADY_CLOCKED_IN | 05 R-24 | `supabase/tests/t16-punch.test.sql` |  |
| TC-314 | pgTAP | punch_in: non assegnato, turno rimosso, mese chiuso | 07 punch_in, 05 R-41 | `supabase/tests/t16-punch.test.sql` |  |
| TC-315 | pgTAP | zona: override, posizione assente, simulata | 05 R-22, 12 Posizione simulata | `supabase/tests/t16-zone.test.sql` |  |
| TC-316 | pgTAP | TL fuori zona: notifica agli admin | 05 R-23 | `supabase/tests/t16-zone.test.sql` |  |
| TC-317 | pgTAP | regole delle pause | 05 R-25, 07 start_break, end_break | `supabase/tests/t16-breaks.test.sql` |  |
| TC-318 | pgTAP | orari dal telefono online | 05 R-26 | `supabase/tests/t16-punch.test.sql` |  |
| TC-319 | pgTAP | servizio closed non si riapre | 06 Servizio | `supabase/tests/t16-punch.test.sql` |  |
| TC-320 | pgTAP | registro dell'entrata senza coordinate | 05 R-90, 15 Dati | `supabase/tests/t16-punch.test.sql` |  |
| TC-60 | e2e-mobile+pwa | login Marco → si apre Timbra | 13 | `apps/mobile/e2e/maestro/t16-tc60.yaml · apps/mobile/e2e/pwa/t16-timbra.spec.ts` |  |
| TC-61a | e2e-mobile+pwa | TC-61 fino a Riprendi: timbra in zona → timer → Pausa → Riprendi | 13 TC-61, 14 T-16 | `apps/mobile/e2e/maestro/t16-tc61a.yaml · apps/mobile/e2e/pwa/t16-timbra.spec.ts` |  |
| TC-63 | e2e-mobile+pwa | posizione lontana → foglio fuori zona → Timbra comunque → riquadro ambra | 13, 08 M-06 | `apps/mobile/e2e/maestro/t16-tc63.yaml · apps/mobile/e2e/pwa/t16-timbra.spec.ts` |  |
| TC-321 | pwa | M-05 prima dell'entrata | 08 M-05, 05 R-21 | `apps/mobile/e2e/pwa/t16-timbra.spec.ts` |  |
| TC-322 | unit | lettura della posizione | 12 Posizione | `apps/mobile/src/__tests__/t16-location.test.ts` |  |

## T-17

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-25 | pgTAP | stesso client_op_id due volte → una riga | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-26 | pgTAP | device_now 10 min avanti → clock_skew_flag, notifica admin | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-90 | pgTAP | entrata, pausa, fine pausa in coda con p_shift_id | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-91 | pgTAP | end_break ripetuta → stessa risposta | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-92 | pgTAP | online con device_at 1 h prima → ora del server | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-116 | pgTAP | rifiuto dalla coda → { ok: false }, registro, punch_rejected | 13 | `supabase/tests/t17-queue.test.sql` |  |
| TC-62 | e2e-mobile+pwa | offline → Inizia turno → In coda: 1 → rete → coda vuota | 13 | `apps/mobile/e2e/maestro/t17-tc62.yaml · apps/mobile/e2e/pwa/t17-offline.spec.ts` |  |
| TC-62b | e2e-mobile+pwa | coda con 2 azioni → Esci → foglio → Resta | 13 | `apps/mobile/e2e/maestro/t17-tc62b.yaml · apps/mobile/e2e/pwa/t17-offline.spec.ts` |  |
| TC-323 | pgTAP | limiti della coda | 05 R-21, R-26 | `supabase/tests/t17-queue.test.sql` |  |
| TC-324 | pgTAP | idempotenza di start_break, request_end, send_sos, add_expense | 05 R-26, 07 3b | `supabase/tests/t17-queue.test.sql` |  |
| TC-325 | unit | outbox: scrittura e ordine | 12 Coda locale 1, 4 | `apps/mobile/src/__tests__/t17-outbox.test.ts` |  |
| TC-326 | unit | esiti della sincronizzazione | 12 Coda locale 5 | `apps/mobile/src/__tests__/t17-outbox.test.ts` |  |
| TC-327 | unit | stato ottimistico | 12 Coda locale 2 | `apps/mobile/src/__tests__/t17-optimistic.test.ts` |  |
| TC-328 | unit | logout svuota tutto | 12 regole 7, 8, 08 M-01 | `apps/mobile/src/__tests__/t17-outbox.test.ts` |  |
| TC-329 | unit | store PWA su IndexedDB | 02 Coda offline, 12 | `apps/mobile/src/__tests__/t17-store.test.ts` |  |
| TC-330 | pwa | riquadri della coda sulla PWA | 08 M-05, 12 | `apps/mobile/e2e/pwa/t17-offline.spec.ts` |  |
| TC-331 | e2e-mobile | app uccisa con azioni in coda: niente si perde | 14 T-17 | `apps/mobile/e2e/maestro/t17-tc331-kill.yaml` |  |

## T-18

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-29 | pgTAP | request_end di Marco, notifica TL | 13 | `supabase/tests/t18-end.test.sql` |  |
| TC-30 | pgTAP | Giulia confirm_end: uscita = richiesta, pausa chiusa | 13 | `supabase/tests/t18-end.test.sql` |  |
| TC-31 | pgTAP | Giulia deny_end: richiesta tolta, end_denied | 13 | `supabase/tests/t18-end.test.sql` |  |
| TC-61 | e2e-mobile+pwa | Timbra → Pausa → Riprendi → Fine turno → "Fine turno richiesta" | 13 | `apps/mobile/e2e/maestro/t18-tc61.yaml · apps/mobile/e2e/pwa/t18-fine.spec.ts` |  |
| TC-332 | pgTAP | cancel_end_request | 07 cancel_end_request, 06 | `supabase/tests/t18-end.test.sql` |  |
| TC-333 | pgTAP | chi conferma | 07 confirm_end/deny_end, 03 | `supabase/tests/t18-end.test.sql` |  |
| TC-334 | pgTAP | richiesta in pausa e TL assente | 05 R-25, R-30 | `supabase/tests/t18-end.test.sql` |  |
| TC-335 | pwa | Timbra con richiesta e dopo la conferma | 08 M-05, M-07 | `apps/mobile/e2e/pwa/t18-fine.spec.ts` |  |
| TC-336 | pwa | Servizio: richiesta di fine | 08 M-09 | `apps/mobile/e2e/pwa/t18-fine.spec.ts` |  |

## T-19

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-32 | pgTAP | Giulia TL con altri, request_end → INVALID_STATE | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-33 | pgTAP | transfer_team_leader a Marco | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-34 | pgTAP | close_service 2 di 3, servizio ancora open | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-35 | pgTAP | resolve_out_of_zone arrivo 07:35 per Luca | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-36 | pgTAP | arrivo nel futuro → FUTURE_TIME | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-93 | pgTAP | chiusura per tutti: uscita di Marco = 11:50 | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-94 | pgTAP | confirm_end dell'ultimo → servizio closed (R-32b) | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-95 | pgTAP | Giulia sul proprio fuori zona → FORBIDDEN, admin sì | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-110 | pgTAP | save_service_report con servizio ancora open | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-112 | pgTAP | transfer a chi ha chiesto di finire → INVALID_STATE | 13 | `supabase/tests/t19-service.test.sql` |  |
| TC-64 | e2e-mobile+pwa | Servizio → Era sul punto → card sparisce, badge diminuisce | 13 | `apps/mobile/e2e/maestro/t19-tc64.yaml · apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |
| TC-65 | e2e-mobile+pwa | Chiudi per tutti tranne Luca → report → note → Salva | 13, 08 M-10, M-11 | `apps/mobile/e2e/maestro/t19-tc65.yaml · apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |
| TC-72 | e2e-mobile+pwa | Passa il ruolo: chi ha chiesto di finire non compare | 13 | `apps/mobile/e2e/maestro/t19-tc72.yaml · apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |
| TC-337 | pgTAP | close_service | 07 close_service, 05 R-32 | `supabase/tests/t19-service.test.sql` |  |
| TC-338 | pgTAP | TL rimasto solo | 05 R-31 | `supabase/tests/t19-service.test.sql` |  |
| TC-339 | pgTAP | transfer_team_leader | 07 transfer_team_leader | `supabase/tests/t19-service.test.sql` |  |
| TC-340 | pgTAP | vincoli di resolve_out_of_zone | 05 R-36 | `supabase/tests/t19-oz.test.sql` |  |
| TC-341 | pgTAP | report del servizio e personale | 05 R-34, R-35, 07 | `supabase/tests/t19-report.test.sql` |  |
| TC-343 | pwa | Servizio in tempo reale su due telefoni | 14 T-19, 07 Realtime | `apps/mobile/e2e/pwa/t19-realtime.spec.ts` |  |
| TC-344 | pwa | M-09 e M-12 | 08 M-09, M-12 | `apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |
| TC-345 | pwa | M-08 report | 08 M-08 | `apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |
| TC-346 | pwa | M-07 TL solo | 08 M-07 | `apps/mobile/e2e/pwa/t19-servizio.spec.ts` |  |

## T-20

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-111 | pgTAP | revoke_leave senza motivo / con motivo / ferie finite | 13 | `supabase/tests/t20-leave.test.sql` |  |
| TC-89 | e2e-admin | Ferie → Annulla ferie di Luca → stato Annullata con motivo | 13 | `apps/admin/e2e/t20-ferie.spec.ts` |  |
| TC-347 | pgTAP | request_leave | 05 R-50, 07 request_leave | `supabase/tests/t20-leave.test.sql` |  |
| TC-348 | pgTAP | cancel_leave e decide_leave | 05 R-50, R-51, D-17 | `supabase/tests/t20-leave.test.sql` |  |
| TC-349 | pgTAP | ferie e avviso leave | 05 R-51, R-52 | `supabase/tests/t20-leave.test.sql` |  |
| TC-350 | e2e-admin | A-08 e calendario | 09 A-08, 14 T-20 | `apps/admin/e2e/t20-ferie.spec.ts` |  |
| TC-351 | pwa | M-19 e M-25 | 08 M-19, M-25 | `apps/mobile/e2e/pwa/t20-ferie.spec.ts` |  |

## T-21

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-41 | pgTAP | Marco con Max → SWAP_BLOCKED | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-42 | pgTAP | candidato Luca non K9 bloccato | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-43 | pgTAP | cambio accettato, Zeus resta | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-100 | pgTAP | save_shift sposta s5 → cambio cancelled | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-101 | pgTAP | dopo il cambio Marco legge VIP-A · Team | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-123 | pgTAP | request_swap su s3 iniziato → SHIFT_STARTED | 13 | `supabase/tests/t21-swap.test.sql` |  |
| TC-68 | e2e-mobile+pwa | cambio K9: bloccati in rosso, idonei in verde | 13 | `apps/mobile/e2e/maestro/t21-tc68.yaml · apps/mobile/e2e/pwa/t21-cambio.spec.ts` |  |
| TC-352 | pgTAP | swap_candidates | 05 R-61, R-62, R-63 | `supabase/tests/t21-swap.test.sql` |  |
| TC-353 | pgTAP | request_swap | 05 R-60, 07 request_swap | `supabase/tests/t21-swap.test.sql` |  |
| TC-354 | pgTAP | respond_swap | 05 R-64, 06 | `supabase/tests/t21-swap.test.sql` |  |
| TC-355 | pgTAP | cancel_swap e scadenza | 05 R-65, 07 job_swap_expiry | `supabase/tests/t21-swap.test.sql` |  |
| TC-356 | pwa | riquadri di cambio in M-02 | 08 M-02, M-04 | `apps/mobile/e2e/pwa/t21-cambio.spec.ts` |  |

## T-22

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-37 | pgTAP | mese chiuso, correct_time_entry → MONTH_CLOSED | 13 | `supabase/tests/t22-hours.test.sql` |  |
| TC-38 | pgTAP | close_month con timbrature aperte → OPEN_ENTRIES | 13 | `supabase/tests/t22-hours.test.sql` |  |
| TC-119 | pgTAP | hours_report never_opened per s4 | 13 | `supabase/tests/t22-hours.test.sql` |  |
| TC-83 | e2e-admin | Ore → Fuori zona → Correggi senza / con motivo | 13 | `apps/admin/e2e/t22-ore.spec.ts` |  |
| TC-84 | e2e-admin | Chiudi novembre → Correggi sparisce → Riapri con motivo | 13 | `apps/admin/e2e/t22-ore.spec.ts` |  |
| TC-357 | pgTAP | correct_time_entry | 05 R-40, D-17 | `supabase/tests/t22-correct.test.sql` |  |
| TC-358 | pgTAP | correzione che chiude l'ultima timbratura | 05 R-32b, R-40 | `supabase/tests/t22-correct.test.sql` |  |
| TC-359 | pgTAP | chiusura e riapertura del mese | 05 R-41, R-42, 07 close_month, reopen_month | `supabase/tests/t22-month.test.sql` |  |
| TC-360 | pgTAP | hours_report | 07 hours_report | `supabase/tests/t22-hours.test.sql` |  |
| TC-361 | pwa | M-27 Ore di oggi | 08 M-27 | `apps/mobile/e2e/pwa/t22-ore.spec.ts` |  |
| TC-362 | e2e-admin | A-09 riquadri e filtri | 09 A-09 | `apps/admin/e2e/t22-ore.spec.ts` |  |

## T-23

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-86 | e2e-admin | Report → operatore → ‹ Report torna al Report | 13 | `apps/admin/e2e/t23-report.spec.ts` |  |
| TC-88 | e2e-admin | Export Excel: una riga per operatore × progetto | 13 | `apps/admin/e2e/t23-report.spec.ts` |  |
| TC-363 | edge | export-hours | 07 export-hours, 05 R-95, 14 T-23 | `supabase/functions/_tests/t23-export-hours.test.ts` |  |
| TC-364 | e2e-admin | A-11 tabella | 09 A-11 | `apps/admin/e2e/t23-report.spec.ts` |  |

## T-24

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-103 | pgTAP | token registrato da Luca dopo Davide passa a Luca | 13 | `supabase/tests/t24-push.test.sql` |  |
| TC-365 | unit | testi e link di ogni kind | 11 tabella, 14 T-24 | `packages/shared/src/__tests__/t24-notifications.test.ts` |  |
| TC-366 | edge | Edge Function push | 07 push, 11 | `supabase/functions/_tests/t24-push.test.ts` |  |
| TC-367 | pgTAP | register/unregister_push_token | 07 register_push_token | `supabase/tests/t24-push.test.sql` |  |
| TC-368 | pgTAP | mark_notifications_read solo sulle proprie | 07 mark_notifications_read | `supabase/tests/t24-push.test.sql` |  |
| TC-369 | pgTAP | insert in notifications chiama push con l'header segreto | 02 Flusso dei dati, 07 push | `supabase/tests/t24-push.test.sql` |  |
| TC-370 | pgTAP | nessuna notifica a chi fa l'azione | 11 Regole | `supabase/tests/t24-push.test.sql` |  |
| TC-371 | pwa | M-21 notifiche | 08 M-21, M-02 | `apps/mobile/e2e/pwa/t24-notifiche.spec.ts` |  |
| TC-372 | pwa | service worker e link diretti | 11, 02 Target iPhone | `apps/mobile/e2e/pwa/t24-sw.spec.ts` |  |
| TC-373 | pwa | PWA senza permesso notifiche | 11 | `apps/mobile/e2e/pwa/t24-notifiche.spec.ts` |  |
| TC-374 | manuale | ogni kind arriva sul telefono con app chiusa (APK e PWA) e il tocco apre la schermata giusta | 14 T-24 | `sviluppo/PER-ANDREA.md` | android,iphone,firebase |

## T-25

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-50 | pgTAP | job_overtime alle 23:31: una sola volta | 13 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-104 | pgTAP | job_end_request_reminder dopo 31 min, non dopo altri 10 | 13 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-120 | pgTAP | job_backup_check: backup_missing una volta | 13 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-121 | pgTAP | job_cleanup_ops: notifiche oltre 90 giorni | 13 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-375 | pgTAP | job_cert_expiry a 30, 7, 0 giorni | 05 R-82, 14 T-25 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-427 | pgTAP | riepilogo settimanale delle scadenze agli admin | 05 R-82, D-59 | `supabase/tests/t25-jobs.test.sql` |  |
| TC-376 | pgTAP | pianificazione pg_cron | 07 Job pianificati | `supabase/tests/t25-jobs.test.sql` |  |
| TC-377 | pgTAP | cambio d'ora senza doppi invii | 07 job_runs | `supabase/tests/t25-jobs.test.sql` |  |
| TC-378 | pwa | promemoria in app | 05 R-33, 08 M-05, M-09 | `apps/mobile/e2e/pwa/t25-promemoria.spec.ts` |  |
| TC-423 | pgTAP | job_cleanup_ops su client_ops | 07 job_cleanup_ops | `supabase/tests/t25-jobs.test.sql` |  |

## T-26

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-379 | pgTAP | cronologia del turno | 05 R-90, 07 shift_history | `supabase/tests/t26-history.test.sql` |  |
| TC-380 | unit | testi del registro | 05 R-90 | `packages/shared/src/__tests__/t26-audit-text.test.ts` |  |
| TC-381 | e2e-admin | A-12 Registro | 05 R-91, 09 A-12, A-03 | `apps/admin/e2e/t26-registro.spec.ts` |  |

## T-30

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-44 | pgTAP | spesa con turno attivo collegata in automatico | 13 | `supabase/tests/t30-expenses.test.sql` |  |
| TC-45 | pgTAP | nota inviata, add_expense → REPORT_LOCKED | 13 | `supabase/tests/t30-expenses.test.sql` |  |
| TC-97 | pgTAP | invio il 26 → REPORT_TOO_EARLY, il 30 passa | 13 | `supabase/tests/t30-expenses.test.sql` |  |
| TC-122 | pgTAP | file non caricato → RECEIPT_REQUIRED | 13 | `supabase/tests/t30-expenses.test.sql` |  |
| TC-66 | e2e-mobile+pwa | Nuova spesa senza foto disabilitata; con foto → riga | 13 | `apps/mobile/e2e/maestro/t30-tc66.yaml · apps/mobile/e2e/pwa/t30-spese.spec.ts` |  |
| TC-67 | e2e-mobile+pwa | invio dall'ultimo giorno; prima "Potrai inviarla dal 30 novembre" | 13, 08 M-15, R-74 | `apps/mobile/e2e/maestro/t30-tc67.yaml · apps/mobile/e2e/pwa/t30-spese.spec.ts` |  |
| TC-383 | pgTAP | add_expense | 05 R-70, R-71, R-72 | `supabase/tests/t30-expenses.test.sql` |  |
| TC-384 | pgTAP | spesa dalla coda su nota inviata | 05 R-74, 07 8b | `supabase/tests/t30-expenses.test.sql` |  |
| TC-385 | pgTAP | delete_expense | 05 R-73, 07 delete_expense | `supabase/tests/t30-expenses.test.sql` |  |
| TC-386 | pgTAP | send e reopen della nota | 05 R-74, R-75, 06, 07 send_expense_report, reopen_expense_report | `supabase/tests/t30-reports.test.sql` |  |
| TC-387 | unit | totali e compressione | 05 R-76, 02 Foto scontrino | `packages/shared/src/__tests__/t30-expenses.test.ts` |  |
| TC-388 | pwa | M-13 stati | 08 M-13 | `apps/mobile/e2e/pwa/t30-spese.spec.ts` |  |
| TC-389 | pwa | M-14 progetto | 08 M-14 | `apps/mobile/e2e/pwa/t30-spese.spec.ts` |  |
| TC-390 | pwa | spesa offline con foto | 14 T-30, 12 | `apps/mobile/e2e/pwa/t30-spese.spec.ts` |  |

## T-31

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-46 | pgTAP | nota con 3 righe, approvate 2 | 13 | `supabase/tests/t31-decide.test.sql` |  |
| TC-47 | pgTAP | rifiuto senza motivo → REASON_REQUIRED | 13 | `supabase/tests/t31-decide.test.sql` |  |
| TC-48 | pgTAP | l'admin non vede note, righe e scontrini in bozza; li vede dopo l'invio | 13, D-68 | `supabase/tests/t31-nudge.test.sql` |  |
| TC-96 | pgTAP | Sara sulla propria nota → SELF_DECISION | 13 | `supabase/tests/t31-decide.test.sql` |  |
| TC-85 | e2e-admin | Note spese → togli una spunta → Approva → totali | 13 | `apps/admin/e2e/t31-spese.spec.ts` |  |
| TC-391 | pgTAP | decide_expense_report | 05 R-75, 06 | `supabase/tests/t31-decide.test.sql` |  |
| TC-392 | pgTAP | il TL non vede le bozze del turno | 03, 07 service_summary, D-68 | `supabase/tests/t31-nudge.test.sql` |  |
| TC-393 | pgTAP | niente solleciti né notifiche sulle spese | 05 R-77, 11, D-68 | `supabase/tests/t31-nudge.test.sql` |  |
| TC-394 | edge | export-expenses | 07 export-expenses | `supabase/functions/_tests/t31-export-expenses.test.ts` |  |
| TC-395 | pwa | M-25 e M-26 | 08 M-25, M-26 | `apps/mobile/e2e/pwa/t31-approva.spec.ts` |  |
| TC-396 | e2e-admin | A-10 note spese | 09 A-10 | `apps/admin/e2e/t31-spese.spec.ts` |  |

## T-31b

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-106 | edge | archive-expense-report: PDF con riepilogo e 2 pagine scontrino | 13 | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-107 | edge | purge senza PDF scaricato → INVALID_STATE | 13 | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-107b | edge | purge senza backup → INVALID_STATE | 13 | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-108 | edge | purge solo delle note approved, registro | 13 | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-109 | pgTAP | storage_status warn per autonomia 1,6 mesi | 13 | `supabase/tests/t31b-storage.test.sql` |  |
| TC-109b | pgTAP | storage_status warn per l'80% | 13 | `supabase/tests/t31b-storage.test.sql` |  |
| TC-109c | pgTAP | meno di 30 giorni di misure: solo 80% | 13 | `supabase/tests/t31b-storage.test.sql` |  |
| TC-89b | e2e-admin | ZIP dei PDF; Libera lo spazio disattivato senza backup | 13 | `apps/admin/e2e/t31b-archivio.spec.ts` |  |
| TC-397 | pgTAP | trigger archive_on_approve | 04 archive_on_approve, 05 R-78 | `supabase/tests/t31b-archive.test.sql` |  |
| TC-398 | edge | permessi e stati dell'archivio | 07 archive-expense-report | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-399 | pgTAP | mark_archive_downloaded e storage_status solo admin | 07 mark_archive_downloaded, storage_status | `supabase/tests/t31b-archive.test.sql` |  |
| TC-438 | pgTAP | PDF dell'invio: trigger | 04 archive_on_approve, D-68 | `supabase/tests/t31b-archive.test.sql` |  |
| TC-439 | edge | PDF dell'invio e PDF finale | 07 archive-expense-report, R-78, D-68 | `supabase/functions/_tests/t31b-archive.test.ts` |  |
| TC-400 | e2e-admin+pwa | banner dello spazio | 05 R-79, 09, 08, 14 T-31b | `apps/admin/e2e/t31b-banner.spec.ts · apps/mobile/e2e/pwa/t31b-banner.spec.ts` |  |
| TC-401 | pgTAP | job_storage_usage | 05 R-79 | `supabase/tests/t31b-storage.test.sql` |  |
| TC-402 | unit | backup-storage.ts e restore-storage.ts | 02 Rilascio, 15 Backup | `supabase/scripts/__tests__/t31b-backup-storage.test.ts` |  |
| TC-403 | build | workflow di backup | 02 Rilascio, 15 | `scripts/checks/t31b-backup-workflow.test.ts` |  |
| TC-404 | ci | ripristino di prova in CI | 15 Ripristino, 14 T-31b | `.github/workflows/ci.yml` |  |
| TC-405 | ci | backup notturno reale su R2 di database e file | 14 T-31b | `.github/workflows/backup.yml` | r2,supabase-staging |

## T-32

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-406 | pgTAP | mark_channel_read | 07 mark_channel_read | `supabase/tests/t32-chat.test.sql` |  |
| TC-407 | pgTAP | push della chat | 11 Regole chat_message | `supabase/tests/t32-chat.test.sql` |  |
| TC-408 | pgTAP | membri calcolati | 04 Canali chat, 03 is_channel_member, D-19 | `supabase/tests/t32-chat.test.sql` |  |
| TC-409 | pwa | M-16 e M-17 | 08 M-16, M-17, 14 T-32 | `apps/mobile/e2e/pwa/t32-chat.spec.ts` |  |

## T-33

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-440 | build | SOS nativo: Non disturbare e servizio in primo piano | 08 M-22c, 11 sos, D-69 S-4 S-7 | `scripts/checks/t33-sos-native.test.ts` |  |
| TC-117 | pgTAP | resolve_sos di Giulia poi admin → INVALID_STATE | 13 | `supabase/tests/t33-sos.test.sql` |  |
| TC-69 | e2e-mobile+pwa | SOS rilasciato a 1 s: niente; 2 s: foglio | 13 | `apps/mobile/e2e/maestro/t33-tc69.yaml · apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-71 | e2e-mobile+pwa | notifica sos → M-22b → Chiudi con motivo e seconda conferma → "Chiuso da" | 13 | `apps/mobile/e2e/maestro/t33-tc71.yaml · apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-410 | pgTAP | send_sos | 05 R-85, 07 send_sos | `supabase/tests/t33-sos.test.sql` |  |
| TC-411 | pgTAP | chi chiude un SOS | 07 resolve_sos | `supabase/tests/t33-sos.test.sql` |  |
| TC-412 | pwa | SOS in coda e gestito | 08 M-22, M-18 | `apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-429 | pgTAP | SOS: destinatari in servizio e fuori turno | 05 R-85, D-69 S-1 | `supabase/tests/t33-sos.test.sql` |  |
| TC-430 | pwa | senza rete la card SOS mostra Chiama 112 | 08 M-22, D-69 S-5 | `apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-431 | pgTAP | respond_sos: Accetta / Rifiuta | 07 respond_sos, D-69 S-2 | `supabase/tests/t33-sos.test.sql` |  |
| TC-432 | pwa | Accetta da M-22b; chi l'ha mandato vede chi arriva | 08 M-22b, D-69 S-2 | `apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-433 | pgTAP | report_sos: chi ha accettato per primo, l'admin completa | 07 report_sos, D-69 S-6 | `supabase/tests/t33-sos.test.sql` |  |
| TC-434 | pgTAP | chi l'ha mandato chiude il proprio SOS | 07 resolve_sos, D-69 S-6 | `supabase/tests/t33-sos.test.sql` |  |
| TC-435 | pwa | chi l'ha mandato chiude dalla card SOS | 08 M-18, M-22b, D-69 S-6 | `apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-441 | pgTAP | update_sos_position: posizione dal vivo | 07 update_sos_position, D-69 S-8 | `supabase/tests/t33-sos.test.sql` |  |
| TC-442 | pwa | posizione dal vivo in M-22b | 08 M-18, M-22b, D-69 S-8 | `apps/mobile/e2e/pwa/t33-sos.spec.ts` |  |
| TC-443 | build | posizione dal vivo con l'app in secondo piano (servizio SOS) | 08 M-18, 11 sos, D-69 S-7 S-8, D-72 | `scripts/checks/t33-sos-native.test.ts` |  |
| TC-444 | unit | SOS con 4 pressioni dei tasti del volume | 02 SOS, D-69, D-74 | `apps/mobile/src/__tests__/t33-volume.test.ts · scripts/checks/t33-sos-native.test.ts` |  |
| TC-445 | e2e-mobile | SOS dai tasti del volume a schermo spento | D-69, D-74 | `apps/mobile/e2e/maestro/t33-tc445-volume.yaml` |  |
| TC-446 | e2e-mobile | tasti del volume a schermo acceso: prima la conferma | D-69, D-74 | `apps/mobile/e2e/maestro/t33-tc446-volume-acceso.yaml` |  |
| TC-447 | e2e-mobile | schermata di conferma aperta e i tasti continuano | D-69, D-74 | `apps/mobile/e2e/maestro/t33-tc447-volume-insiste.yaml` |  |
| TC-448 | pgTAP | diretta dell'SOS: chi la manda, chi la guarda, chiusura | 07 sos_live_*, 04 sos_live_sessions, D-69 S-9, D-75 | `supabase/tests/t33-sos-live.test.sql` |  |
| TC-449 | edge | Edge Function sos-live con un SFU finto | 07 sos-live, D-69 S-9, D-75 | `supabase/functions/_tests/t33-sos-live.test.ts` |  |
| TC-450 | unit | diretta lato telefono: quando, qualità, scambio SDP | 02 SOS, D-69 S-9, D-71, D-75 | `apps/mobile/src/__tests__/t33-live.test.ts` |  |
| TC-451 | build | diretta: WebRTC sull'APK, nessuna registrazione, token solo nella Edge Function | 02 SOS, 15 Segreti, D-69 S-9, D-71, D-75 | `scripts/checks/t33-sos-native.test.ts` |  |
| TC-452 | manuale | diretta vera da Android a Android e iPhone (PWA) | 08 M-22, M-22b, D-69 S-9, D-71, D-75 | `sviluppo/PER-ANDREA.md` | android,iphone,cloudflare |
| TC-453 | manuale | diretta ferma in secondo piano e a SOS chiuso, nessuna registrazione, traffico | 05 R-85, D-69 S-9, D-75 | `sviluppo/PER-ANDREA.md` | android,iphone,cloudflare |

## T-34

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-413 | pwa | accessibilità automatica | 10 Accessibilità, 13 Prima del rilascio | `apps/mobile/e2e/pwa/t34-a11y.spec.ts` |  |
| TC-414 | pwa | tema scuro su tutte le schermate | 13 Prima del rilascio, 10 | `apps/mobile/e2e/pwa/t34-dark.spec.ts` |  |
| TC-415 | pwa | tablet oltre 600 pt | 10 Tablet | `apps/mobile/e2e/pwa/t34-tablet.spec.ts` |  |
| MAN-01 | manuale | PWA su iPhone (iOS 16.4+): installazione, permesso notifiche, sos/end_confirmed/service_opened con app chiusa, Timbra offline e sincronizzazione, foto dalla fotocamera | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-02 | manuale | iPhone SE, notch, Dynamic Island, Android con foro e con tasti: niente sotto notch, isola o barre | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-03 | manuale | Tema scuro su tutte le schermate (sul telefono) | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-04 | manuale | Testo di sistema al massimo: nessun taglio su Timbra, Servizio, Nuova spesa | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-05 | manuale | VoiceOver e TalkBack: Timbra completa usabile | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-06 | manuale | Pannello su Chrome, Edge, Safari a 1280 e 1920 px su workers.dev di staging | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-07 | manuale | Invito e reset arrivano a Gmail e Outlook, non nello spam, link all'ambiente giusto | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-08 | manuale | Operatori installano la PWA solo da ephorax-app.k9pro.workers.dev | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-09 | manuale | PWA: notifica toccata con app chiusa apre la schermata giusta; indirizzo interno non dà 404 | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-10 | manuale | APK: push Android con app chiusa (FCM su EAS) | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-11 | manuale | Pannello e PWA: intestazioni presenti (curl -I), nessun errore CSP, mappa di A-13 visibile | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-12 | manuale | Backup: ripristino completo di prova (database + file da R2) con la chiave age stampata | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |
| MAN-13 | manuale | APK: installazione da link su Android pulito; aggiornamento sotto min_android_version | 13 Prima del rilascio | `sviluppo/PER-ANDREA.md` |  |

## T-35

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-114 | pgTAP | job_retention su mese chiuso non esportato, poi esportato | 13 | `supabase/tests/t35-retention.test.sql` |  |
| TC-416 | pgTAP | export dei dati di una persona | 15 GDPR, 14 T-35 | `supabase/tests/t35-export-person.test.sql` |  |
| TC-417 | pgTAP | cosa cancella job_retention | 05 R-95 | `supabase/tests/t35-retention.test.sql` |  |

## T-36

| ID | Tipo | Cosa | Fonte | File | Accesso |
|---|---|---|---|---|---|
| TC-418 | build | workflow di deploy | 02 Rilascio, 14 T-36 | `scripts/checks/t36-deploy-workflow.test.ts` |  |
| TC-419 | manuale | APK dal link con push, PWA dalla Home con notifica, admin in produzione, invito a Gmail, primo backup su R2 | 14 T-36 | `sviluppo/PER-ANDREA.md` | produzione,andrea |
| TC-420 | e2e-mobile | aggiornamento obbligatorio dell'APK | 08 M-00, 02 Rilascio | `apps/mobile/e2e/maestro/t36-tc420-update.yaml` |  |
| TC-421 | build | configurazione Expo ed EAS | 02 Rilascio, 12 Posizione | `scripts/checks/t36-app-config.test.ts` |  |
