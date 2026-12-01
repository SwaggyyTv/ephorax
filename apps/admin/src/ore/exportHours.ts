'use client';
// Esporta Excel / PDF delle ore (07 export-hours; 09 A-06 Ore e report, A-11). T-23, TC-88.
// fetch diretto e non functions.invoke: invoke legge come testo i tipi che non conosce e rovinerebbe il file .xlsx.
import { supabase } from '../supabase';

export interface ExportParams {
  p_from: string;
  p_to: string;
  p_profile_id?: string | null;
  p_project_id?: string | null;
  p_status?: string | null;
}

/** Scarica il file; ritorna il codice di errore di 07 o null. */
export function exportHours(params: ExportParams, format: 'xlsx' | 'pdf'): Promise<string | null> {
  return downloadExport('export-hours', { p_profile_id: null, p_project_id: null, p_status: null, ...params, format }, `ore.${format}`);
}

/** POST a una Edge Function di export (export-hours, export-expenses) e download del file; codice di errore di 07 o null. */
export async function downloadExport(fn: string, body: Record<string, unknown>, fallbackName: string): Promise<string | null> {
  const sb = supabase();
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return 'NOT_AUTHENTICATED';
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/functions/v1/${fn}`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    return j?.error?.code ?? 'INTERNAL';
  }
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return null;
}
