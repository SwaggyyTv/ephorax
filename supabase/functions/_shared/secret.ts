// Header segreto delle funzioni chiamate dal database (07 Edge Functions; D-29): confronto a tempo costante.
export function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** true se la richiesta porta l'header x-webhook-secret giusto (PUSH_WEBHOOK_SECRET). */
export const fromDatabase = (req: Request) => sameSecret(req.headers.get('x-webhook-secret') ?? '', Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '');
