# 10 · Design system

Stile: **minimal, Apple**. Bianco e grigi caldi, nero inchiostro come unico accento, colore solo per gli stati. Riferimento: canvas https://claude.ai/artifact/WbqZXy4g8U1V9tWEA82NX6 (tavola "Linguaggio visivo").

I token vivono in `packages/tokens/src/index.ts` ed esportano lo stesso oggetto per mobile (StyleSheet) e admin (variabili CSS generate in `tokens.css`). **Nessun colore scritto a mano nei componenti.**

## Colori

| Token | Chiaro | Scuro | Uso |
|---|---|---|---|
| `bg` | `#F5F5F7` | `#000000` | sfondo delle schermate |
| `surface` | `#FFFFFF` | `#1C1C1E` | card, fogli, liste raggruppate |
| `surface-2` | `#EEEEF0` | `#2C2C2E` | pulsanti secondari, campi, barra laterale admin |
| `fill` | `#E3E3E8` | `#3A3A3C` | voce attiva nella barra laterale |
| `ink` | `#1D1D1F` | `#F5F5F7` | testo principale, pulsante principale |
| `on-ink` | `#FFFFFF` | `#000000` | testo sul pulsante principale |
| `muted` | `#6E6E73` | `#98989D` | testo secondario (contrasto ≥ 4.5:1 su `bg` e `surface`) |
| `line` | `#E5E5EA` | `#38383A` | separatori 1 px (0.5 pt su iOS) |
| `link` | `#0066CC` | `#4DA3FF` | link, "‹ Indietro", "Annulla" |
| `ok` / `ok-soft` | `#1F7A44` / `#E8F5EC` | `#4CD97B` / `#12301D` | in servizio, approvato, in zona |
| `warn` / `warn-soft` | `#9A4F05` / `#FBF0E1` | `#FFB340` / `#3A2A12` | fuori zona, avvisi, in attesa |
| `bad` / `bad-soft` | `#C4221B` / `#FCEBEA` | `#FF6961` / `#3B1716` | SOS, rifiutato, scaduto, ora attuale |
| `scrim` | `rgba(0,0,0,0.32)` | `rgba(0,0,0,0.6)` | dietro i fogli |

Colori progetto (sfondo tenue / testo), stessi in chiaro; in scuro sfondo = colore pieno al 22% su `surface`, testo = colore chiaro:

| `project_color` | Sfondo | Testo | Pieno (selezione, pallino) |
|---|---|---|---|
| blue | `#E6EEF8` | `#1F4470` | `#2D5C93` |
| purple | `#ECE9F6` | `#3D3470` | `#5B4FA8` |
| pink | `#F7E9EF` | `#7A2448` | `#A83A6A` |
| sand | `#F4EEE3` | `#6B4A18` | `#9A6A22` |
| sage | `#E7F0E5` | `#2F5527` | `#4C7F3F` |

Tema: segue il sistema (`useColorScheme`, `prefers-color-scheme`). Lo scuro è nero puro.

## Tipografia

Font di sistema: **SF Pro** su iOS e Mac, **Roboto** su Android, **Segoe UI Variable** su Windows. Nel pannello: `font-family: -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Roboto, system-ui, sans-serif`. Nessun font scaricato. Numeri di orari e importi sempre con cifre tabellari (`fontVariant: ['tabular-nums']`).

| Token | Dimensione / peso / interlinea | Uso |
|---|---|---|
| `large-title` | 34 / 700 / 41, tracking -0.5 (Android 32) | titolo di scheda: Timbra, I miei turni |
| `title` | 24 / 700 / 30 | titolo pannello, scheda turno |
| `headline` | 17 / 600 / 22 | titolo card |
| `body` | 17 / 400 / 22 (Android 16) | testo, righe di lista |
| `callout` | 15 / 400 / 20 | testo secondario nelle card |
| `footnote` | 13 / 400 / 18 | etichette, didascalie |
| `section` | 13 / 500 / 18, maiuscolo, tracking 0.3, `muted` | titoletti delle liste raggruppate |
| `tab` | 10 / 500 (attivo 600) | etichette della barra in basso |
| `timer` | 76 / 300 / 76, tracking -3 | timer di Timbra |
| `amount` | 56 / 300, tracking -1.5 | importo in Nuova spesa |
| `kpi` | 34 / 300, tracking -1 | numeri nella scheda Servizio e nel pannello |

Supporta il testo grande di sistema fino al 200%: niente altezze fisse sui contenitori di testo, le righe vanno a capo.

## Spazi, raggi, ombre

- Scala spazi: 4, 8, 12, 16, 20, 24, 32, 48. Margine laterale schermate mobile: 20. Distanza tra card: 12–14.
- Raggi: card e liste 20 (mobile) / 16 (pannello); fogli 28 in alto; pulsanti pillola = altezza / 2; campi 10; chip 99.
- Ombre: quasi mai. Solo il controllo segmentato attivo (`0 1px 3px rgba(0,0,0,.1)`) e i fogli/modali del pannello (`0 20px 60px rgba(0,0,0,.10)`).

## Componenti

| Componente | Specifica |
|---|---|
| **Button primary** | pillola `ink`, testo `on-ink` 17/500, altezza 52 (mobile) / 36–40 (pannello). Premuto: opacità 0.86 |
| **Button secondary** | pillola `surface-2`, testo `ink` |
| **Button link** | senza sfondo, testo `link` |
| **Button destructive** | testo `bad` senza sfondo, oppure pillola `bad-soft` + testo `bad` (SOS) |
| **Round punch button** | cerchio 176, `ink`, testo `on-ink` 20/600 + ora sotto 12/500, anello esterno 10 px `surface-2` |
| **Card** | `surface`, raggio 20, padding 16, senza bordo |
| **Grouped list** | card con righe da 44+ px, separatore `line` che parte dal testo (non dal bordo), etichetta a sinistra, valore `muted` a destra |
| **Status text** | testo 14/500 colorato (`ok`, `warn`, `bad`) con pallino 7 px davanti quando serve |
| **Chip** | altezza 26–30, raggio 99, `surface-2` + `ink` oppure `*-soft` + colore di stato |
| **Segmented control** | contenitore `surface-2` raggio 9 padding 2, segmento attivo `surface` con ombra leggera, 13/600 |
| **Switch** | nativo; acceso `ok` |
| **Sheet** | dal basso, `surface`, raggio 28, maniglia 36×5 `#D1D1D6`, barra con Annulla (link) · titolo 17/600 · azione |
| **Modal (pannello)** | centrata, max 580 px, raggio 22 |
| **Toast** | pillola `ink` con testo `on-ink`, in basso sopra la tab bar, 3,4 s, `aria-live="polite"` |
| **Tab bar** | vedi sotto |
| **Badge** | cerchio `bad`, numero bianco 10/700, min 17×17, bordo 2 px del colore della barra |
| **Avatar** | cerchio 34–40 con iniziali 13/600; `ink` per il TL, `surface-2` per gli altri |
| **Radius schema** (era Map preview) | schema SVG, non una mappa (D-25): sfondo `surface-2` con una griglia leggera `line`, cerchio del raggio tratteggiato `ink` 1.2 px con riempimento `ink` 6%, punto `ink` con bordo bianco, etichetta "raggio {r} m" `footnote muted`. Sotto, pulsante secondario **Apri in Mappe**. Nel pannello (A-13) al suo posto c'è la mappa Leaflet, in grigi (tile con filtro `grayscale(1)`), con lo stesso cerchio |
| **KPI** | numero `kpi` + etichetta `footnote muted` |
| **Empty / error** | testo `callout muted` centrato; errore con pulsante secondario Riprova |

### Tab bar
- iOS: sfondo `surface` al 88% con blur 20, separatore 0.5 pt `line` in alto, icone a tratto 1.6 (attiva 2.1) 25 pt, etichetta sotto 10 pt; colore attivo `ink`, inattivo `muted`. Altezza 49 + area sicura inferiore.
- Android: barra Material 3, sfondo `surface`, indicatore a pillola 64×32 `surface-2` dietro l'icona attiva, etichette 12 pt. Altezza 80 + area dei gesti.
- Icone (tratto, `currentColor`, viewBox 24): copiare i percorsi `NAVI` dal mockup (Turni, Pianifica, Timbra, Servizio, Spese, Approva, Ore, Chat, Altro).

## Adattamento ai dispositivi

Riferimento: tavola "Adattamento ai dispositivi" del canvas.

- **Aree sicure**: usare sempre `SafeAreaView` / `useSafeAreaInsets` (`react-native-safe-area-context`). Mai margini fissi per notch o barra home. Valori tipici: iPhone con Dynamic Island 59/34 pt, con notch 47/34, SE 20/0; Android con foro 24–52 dp sopra, 24 dp gesti o 48 dp tasti sotto.
- **Barra di stato**: testo scuro su sfondo chiaro, chiaro su scuro (`expo-status-bar` style `auto`).
- **Android**: edge-to-edge attivo, barra di navigazione trasparente.
- **Tablet**: oltre 600 pt di larghezza, liste e dettaglio affiancati (Turni + Scheda turno, Approva + Dettaglio nota). Sotto, una colonna con tasto indietro.
- **Indietro**: gesto dal bordo su iPhone, gesto o tasto di sistema su Android (Expo Router lo gestisce).
- **Tocco minimo**: 44 × 44 pt (iOS), 48 × 48 dp (Android). SOS: pressione 2 s.
- **Pannello Mac / Windows**: è un sito; nessuna barra della finestra finta. Su Windows le scrollbar di sistema; su Mac lo scorrimento elastico.
- **Accessibilità**: tutti i pulsanti con `accessibilityLabel`; icone decorative nascoste agli screen reader; contrasto testo ≥ 4.5:1; animazioni ridotte se il sistema lo chiede.
