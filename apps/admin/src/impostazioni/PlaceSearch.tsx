'use client';
// D-83: campo Luogo del progetto con suggerimenti degli indirizzi da Nominatim (OpenStreetMap, gratuito, senza
// chiave). Si cerca dopo 3 caratteri e 600 ms di pausa (regola di Nominatim: al massimo una richiesta al secondo);
// scelto un suggerimento, il luogo prende il nome breve e la mappa si sposta sul punto. Scelta di Andrea: l'indirizzo
// scritto passa ai server di OpenStreetMap (D-25 lo escludeva).
import { t } from '@ephorax/shared';
import { useEffect, useRef, useState } from 'react';

export interface Place {
  name: string;
  lat: number;
  lng: number;
}
interface Hit {
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
  address?: Record<string, string>;
}

/** Nome breve da mostrare nel campo Luogo (max 80 caratteri). */
export function placeName(h: Hit): string {
  const a = h.address ?? {};
  const street = [a.road, a.house_number].filter(Boolean).join(' ');
  const city = a.city ?? a.town ?? a.village ?? a.municipality ?? '';
  const parts = [h.name && h.name !== a.road ? h.name : '', street, city].filter(Boolean);
  return (parts.length ? parts.join(', ') : h.display_name).slice(0, 80);
}

export function PlaceSearch({
  value,
  onChange,
  onPick,
}: {
  value: string;
  onChange(v: string): void;
  onPick(p: Place): void;
}) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const typed = useRef(false);
  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < 3) return setHits([]);
    const ctl = new AbortController();
    const id = setTimeout(() => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=it&accept-language=it&q=${encodeURIComponent(q)}`;
      fetch(url, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((d: Hit[]) => {
          setHits(d);
          setOpen(true);
        })
        .catch(() => undefined);
    }, 600);
    return () => {
      clearTimeout(id);
      ctl.abort();
    };
  }, [value]);
  return (
    <div className="place-search">
      <input
        value={value}
        onChange={(e) => {
          typed.current = true;
          onChange(e.target.value);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        required
        maxLength={80}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-autocomplete="list"
      />
      {open && hits.length ? (
        <ul className="place-hits" role="listbox" aria-label={t('admin.impostazioni.progetti.suggestions')}>
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon}`} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  typed.current = false;
                  setOpen(false);
                  setHits([]);
                  onPick({
                    name: placeName(h),
                    lat: Number(Number(h.lat).toFixed(6)),
                    lng: Number(Number(h.lon).toFixed(6)),
                  });
                }}
              >
                {h.display_name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
