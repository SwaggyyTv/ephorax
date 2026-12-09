'use client';
// Mappa del progetto (09 A-13 Progetti; 10 Radius schema; D-25): Leaflet con le tile di OpenStreetMap a colori (D-82),
// clic per mettere il punto, cerchio del raggio che segue il cursore, attribuzione "© OpenStreetMap". Nessuna
// ricerca di indirizzi e nessun altro servizio esterno (CSP img-src: solo tile.openstreetmap.org). T-12, TC-294.
import { TID } from '@ephorax/shared';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type * as L from 'leaflet';

export function ProjectMap({
  lat,
  lng,
  radius,
  onPick,
}: {
  lat: number;
  lng: number;
  radius: number;
  onPick(lat: number, lng: number): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof L; map: L.Map; marker: L.CircleMarker | L.Marker; circle: L.Circle } | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    let alive = true;
    // Leaflet usa window: si carica solo nel browser (export statico)
    void import('leaflet').then((mod) => {
      const Lf = (mod as unknown as { default?: typeof L }).default ?? (mod as unknown as typeof L);
      if (!alive || !box.current || map.current) return;
      const m = Lf.map(box.current, { attributionControl: false }).setView([lat, lng], 15);
      Lf.control.attribution({ prefix: false }).addAttribution('© OpenStreetMap').addTo(m);
      Lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'map-tiles' }).addTo(m);
      // icona del punto disegnata in CSS (divIcon): nessuna immagine da caricare
      const marker = Lf.marker([lat, lng], {
        icon: Lf.divIcon({ className: 'map-pin', iconSize: [16, 16] }),
        interactive: false,
      }).addTo(m);
      const circle = Lf.circle([lat, lng], {
        radius,
        className: 'map-radius',
        interactive: true,
        bubblingMouseEvents: true,
      }).addTo(m);
      m.on('click', (e: L.LeafletMouseEvent) =>
        pick.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))),
      );
      map.current = { L: Lf, map: m, marker, circle };
    });
    return () => {
      alive = false;
      map.current?.map.remove();
      map.current = null;
    };
    // la mappa si crea una volta; punto e raggio si aggiornano sotto
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    m.marker.setLatLng([lat, lng]);
    m.circle.setLatLng([lat, lng]);
    // D-82: la mappa segue il punto (coordinate scritte a mano o luogo scelto) e mostra tutto il raggio
    m.map.fitBounds(m.circle.getBounds(), { padding: [24, 24], maxZoom: 17 });
  }, [lat, lng]);
  useEffect(() => {
    const m = map.current;
    if (!m || radius < 25 || radius > 2000) return;
    m.circle.setRadius(radius);
    m.map.fitBounds(m.circle.getBounds(), { padding: [24, 24], maxZoom: 17 });
  }, [radius]);

  return <div ref={box} className="project-map" data-testid={TID.projectMap} />;
}
