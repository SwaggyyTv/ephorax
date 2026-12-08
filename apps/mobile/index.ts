// Avvio del bundle (D-79): lo squillo dell'SOS registra il suo task in background prima di Expo Router, così il
// messaggio arriva anche ad app chiusa (il JS senza interfaccia non carica le schermate).
import './src/sos/ring';
import 'expo-router/entry';
