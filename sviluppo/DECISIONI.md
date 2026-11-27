# Decisioni tecniche (strumenti, versioni, test)

Scelte di sviluppo che non toccano regole, testi o permessi. Quelle che li toccano vanno in `docs/16`.

## Versioni (RISPOSTE secondo giro, 6: ultime stabili compatibili, stesse librerie)
| Cosa | Docs/02 | Usata | Perché |
|---|---|---|---|
| TypeScript | strict | 6.0.3 | la 7.0 non è ancora supportata da typescript-eslint (peer `<6.1`) |
| Postgres | 15 | 17 (default di `supabase init` e dei nuovi progetti) | i progetti nuovi di Supabase partono con la 17; nessuna differenza per lo schema di 04 |
| Expo | SDK 52 | 58 | ultima stabile |
| Next.js | 15+ | 16 | ultima stabile, `output: 'export'` invariato |
| zod | 3 | 4 | stessa libreria, ultima major |
| ESLint | — | 10 (flat config) | ultima stabile |
| Vitest | — | 5 | ultima stabile |
| Config Supabase | `config.toml` | `config.jsonc` | formato creato da Supabase CLI 3.4 |

## Strumenti di sviluppo e test aggiunti (PROMPT, regola 3)
| Pacchetto | Dove | Perché |
|---|---|---|
| `@types/node`, `globals`, `@eslint/js`, `eslint-config-prettier` | radice | tipi e config ESLint |

## Test
- Selezione per ticket: prefisso `tNN-` nel nome del file e `[T-NN]` nel nome del test. Niente `.skip`.
- Stub "non implementato" nei moduli dell'app: servono solo a far compilare i test (PROMPT, Parte B punto 2); i test falliscono per la funzione mancante.
- Test di ID non presenti in `docs/13` sopra TC-200 (es. TC-61a): TC-61 di `docs/13` copre Pausa → Fine turno, ma T-16 chiede solo fino a Riprendi; TC-61a è la parte di TC-61 che T-16 deve far passare.
