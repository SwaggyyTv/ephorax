// Aiuti per l'archivio delle note (R-78): caricamento diretto nello Storage locale con la service role.
export * from '../../../e2e-support';
import { stack } from '../../../e2e-support';

export const api = {
  async putArchive(path: string, body: string): Promise<void> {
    const r = await fetch(`${stack().API_URL}/storage/v1/object/archives/${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${stack().SERVICE_ROLE_KEY}`, 'content-type': 'application/pdf', 'x-upsert': 'true' },
      body,
    });
    if (!r.ok) throw new Error(await r.text());
  },
};
