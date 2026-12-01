// EAS Build (02 Rilascio, D-02): il file di Firebase per FCM non sta nel repository. Su expo.dev c'è come variabile
// d'ambiente GOOGLE_SERVICES_JSON di tipo file (EAS passa il percorso); va bene anche il testo JSON. Prima
// dell'installazione lo si scrive dove app.json lo cerca. T-36.
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';

const v = (process.env.GOOGLE_SERVICES_JSON ?? '').trim();
if (v.startsWith('{')) {
  writeFileSync('google-services.json', v);
  console.log('google-services.json pronto');
} else if (v && existsSync(v)) {
  copyFileSync(v, 'google-services.json');
  console.log('google-services.json pronto');
} else if (process.env.EAS_BUILD_PLATFORM === 'android') {
  console.warn("manca GOOGLE_SERVICES_JSON su EAS: l'APK non riceverà le push (vedi sviluppo/PER-ANDREA.md)");
}
