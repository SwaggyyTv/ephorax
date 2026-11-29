// Corsie per eventi sovrapposti nella vista Settimana (09 A-02): stesso algoritmo di layoutDay del mockup.
// Gli eventi si ordinano per inizio (a parità, il più lungo prima); un gruppo è una catena di eventi che si
// sovrappongono; dentro il gruppo ogni evento prende la prima corsia libera e tutti hanno n = corsie del gruppo.
// Un evento che inizia quando l'altro finisce non si sovrappone. T-14, TC-306.
export interface Seg {
  id: string;
  /** minuti dall'inizio del giorno */
  a: number;
  b: number;
}
export type Laid<T extends Seg> = T & { lane: number; n: number };

export function layoutDay<T extends Seg>(segs: T[]): Laid<T>[] {
  const sorted = [...segs].sort((x, y) => x.a - y.a || y.b - x.b);
  const out: Laid<T>[] = [];
  let cluster: T[] = [];
  let end = -1;
  const flush = () => {
    if (!cluster.length) return;
    const lanes: number[] = [];
    const laid = cluster.map((sg) => {
      let i = lanes.findIndex((le) => le <= sg.a);
      if (i < 0) {
        i = lanes.length;
        lanes.push(0);
      }
      lanes[i] = sg.b;
      return { sg, lane: i };
    });
    for (const { sg, lane } of laid) out.push({ ...sg, lane, n: lanes.length });
    cluster = [];
  };
  for (const sg of sorted) {
    if (cluster.length && sg.a >= end) {
      flush();
      end = -1;
    }
    cluster.push(sg);
    end = Math.max(end, sg.b);
  }
  flush();
  return out;
}
