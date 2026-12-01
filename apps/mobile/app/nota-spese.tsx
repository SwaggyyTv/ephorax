// M-26 Dettaglio nota spese (decisione) (08; R-75, R-76; D-17). "‹ Da approvare", righe con checkbox (tutte spuntate),
// categoria, importo, "{progetto} · {giorno} · anticipata per il VIP", miniatura → scontrino a tutto schermo (URL firmato,
// 07) oppure "Scontrino archiviato nel PDF di {mese}" (R-78). Card totali: Selezionate, Da rimborsare all'operatore, Da
// fatturare al VIP. Motivo (obbligatorio se rifiuti), Approva {n} spese / Rifiuta la nota (decide_expense_report).
// La propria nota in sola lettura con "Serve un altro admin per decidere". T-31, TC-395.
import { useLocalSearchParams } from 'expo-router';
import { DecisionDetail } from '../src/spese/DecisionDetail';

export default function NotaSpese() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  return <DecisionDetail id={id} />;
}
