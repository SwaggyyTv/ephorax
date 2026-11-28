// T-24: titolo, testo e link di ogni kind (docs/13 TC-365; docs/11 tabella delle notifiche).
// Android apre ephorax://{percorso}; la PWA {APP_URL}/{percorso}. Chat e SOS senza luogo; chat troncata a 100 caratteri.
import { describe, expect, test } from 'vitest';
import { notificationContent } from '../index';

const APP = 'https://ephorax-app.k9pro.workers.dev';
const S = '11111111-1111-1111-1111-111111111111';
const base = { shift_id: S, project: 'VIP-A', day: 'Ven 27/11', start: '07:30', name: 'Luca Testa' };

// [kind, payload, titolo, testo, percorso (null = nessun link)]
const CASES: [string, Record<string, unknown>, string, string, string | null][] = [
  ['shift_assigned', base, 'Nuovo turno', 'VIP-A, Ven 27/11 07:30', `turni/${S}`],
  ['shift_changed', { ...base, change: '08:00-20:00' }, 'Turno modificato', 'VIP-A, Ven 27/11: 08:00-20:00', `turni/${S}`],
  ['shift_deleted', base, 'Turno rimosso', 'VIP-A, Ven 27/11 07:30', 'turni'],
  ['service_opened', { ...base, tl: 'Giulia Bianchi' }, 'Servizio aperto', 'Giulia Bianchi ha aperto VIP-A. Puoi timbrare', 'timbra'],
  ['out_of_zone', { ...base, distance: 480 }, 'Timbratura fuori zona', 'Luca Testa ha timbrato a 480 m su VIP-A', 'servizio'],
  ['end_requested', base, 'Richiesta di fine turno', 'Luca Testa chiede di terminare su VIP-A', 'servizio'],
  ['end_confirmed', base, 'Fine turno confermata', 'Il report del turno è pronto', 'timbra'],
  ['end_denied', base, 'Resta in servizio', 'Il team leader ti chiede di restare in servizio', 'timbra'],
  ['tl_transferred', { ...base, from: 'Giulia Bianchi' }, 'Sei il team leader', 'Giulia Bianchi ti ha passato VIP-A', 'servizio'],
  ['overtime_reminder', { ...base, end: '19:30' }, 'Hai finito?', 'VIP-A doveva finire alle 19:30', 'timbra'],
  ['swap_requested', { ...base, from: 'Luca Testa' }, 'Richiesta di cambio turno', 'Luca Testa ti chiede di prendere VIP-A, Ven 27/11', `turni/${S}`],
  ['swap_applied', { ...base, from: 'Luca Testa', to: 'Sara Marini' }, 'Cambio applicato', 'VIP-A Ven 27/11: Luca Testa → Sara Marini', `turni/${S}`],
  ['swap_cancelled', base, 'Cambio annullato', 'VIP-A Ven 27/11: il turno è cambiato o è iniziato', 'turni'],
  ['leave_decided', { from: '03/12', to: '04/12', approved: true }, 'Ferie approvate', '03/12 - 04/12', 'turni'],
  ['leave_revoked', { from: '03/12', to: '04/12', admin: 'Massimiliano', reason: 'Servizio straordinario' }, 'Ferie annullate',
    '03/12 - 04/12, annullate da Massimiliano: Servizio straordinario', 'turni'],
  ['expense_nudge', { admin: 'Massimiliano', month: 'novembre' }, 'Invia la nota spese', 'Massimiliano ti chiede di inviare la nota di novembre', 'spese'],
  ['expense_reminder', { month: 'novembre', count: 3 }, 'Nota spese di novembre', 'Hai 3 spese da inviare', 'spese'],
  ['cert_expiring', { cert: "Porto d'armi", name: 'Luca Testa', date: '27/11/2026' }, 'Certificazione in scadenza',
    "Porto d'armi di Luca Testa scade il 27/11/2026", 'altro/certificazioni'],
  ['backup_missing', { hours: 36 }, 'Backup non riuscito', 'Nessun backup riuscito da 36 ore. Controlla il job di backup su GitHub', null],
];

describe('T-24 notificationContent', () => {
  for (const [kind, payload, title, body, path] of CASES) {
    test(`TC-365 [T-24] ${kind}: titolo, testo e link (11)`, () => {
      const a = notificationContent(kind, payload, 'android');
      expect(a.title).toBe(title);
      expect(a.body).toBe(body);
      expect(a.url).toBe(path === null ? null : `ephorax://${path}`);
      const w = notificationContent(kind, payload, 'web', APP);
      expect(w.title).toBe(title);
      expect(w.url).toBe(path === null ? null : `${APP}/${path}`);
    });
  }

  test('TC-365 [T-24] swap_blocked con i motivi', () => {
    const n = notificationContent('swap_blocked', { ...base, reasons: 'Non ha la certificazione K9' }, 'android');
    expect(n.title).toBe('Cambio non possibile');
    expect(n.body).toBe('Non ha la certificazione K9');
  });

  test('TC-365 [T-24] sos: nessun luogo, link sos/{id}', () => {
    const n = notificationContent('sos', { sos_id: S, name: 'Luca Testa', lat: 45.46, lng: 9.19, project: 'VIP-A' }, 'android');
    expect(n.title).toBe('SOS');
    expect(n.body).toBe('Luca Testa ha chiesto aiuto. Tocca per la posizione');
    expect(n.body).not.toMatch(/45\.46|9\.19|VIP-A/);
    expect(n.url).toBe(`ephorax://sos/${S}`);
  });

  test('TC-365 [T-24] chat_message: titolo = canale, testo troncato a 100 caratteri, nessun luogo', () => {
    const text = 'x'.repeat(150);
    const n = notificationContent('chat_message', { channel_id: S, channel: 'VIP-A · Team', author: 'Giulia Bianchi', text }, 'web', APP);
    expect(n.title).toBe('VIP-A · Team');
    expect(n.body.startsWith('Giulia Bianchi: ')).toBe(true);
    expect(n.body.slice('Giulia Bianchi: '.length).replace('…', '').length).toBe(100);
    expect(n.url).toBe(`${APP}/chat/${S}`);
  });
});
