// M-03 Scheda turno (08): barra "‹ Turni" e chip di stato; blocchi Turno, Cosa succede, Dove (schema del raggio in SVG,
// Apri in Mappe, D-25), Il team, Requisiti (avvisi R-11 per me), La tua timbratura, Note, Report, Cronologia (R-90),
// Chiedi cambio turno (solo assegnato e non iniziato), Gestione per admin / TL / altri. T-15, TC-309, TC-310.
import { useLocalSearchParams } from 'expo-router';
import { ShiftDetail } from '../../src/turni/ShiftDetail';

export default function SchedaTurno() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  return <ShiftDetail id={id} />;
}
