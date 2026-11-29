import type { ExecFileSyncOptions } from 'node:child_process';
export function psql(url: string, args: string[], opts?: ExecFileSyncOptions & { encoding: BufferEncoding }): string;
