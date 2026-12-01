// Foto dello scontrino sulla PWA (02 Foto scontrino: `<input type="file" accept="image/*" capture>`, compressione con
// canvas; M-14). JPEG con lato lungo 1600 px e qualità 0.7 (compressReceipt, TC-387). Su Android vale receipt.native.tsx.
import { compressReceipt, TID } from '@ephorax/shared';
import { createElement, useRef, type ReactElement } from 'react';
import type { Receipt } from './receipt-body';
export type { Receipt } from './receipt-body';

async function compress(file: File): Promise<Receipt> {
  const bmp = await createImageBitmap(file);
  const s = compressReceipt({ width: bmp.width, height: bmp.height });
  const canvas = document.createElement('canvas');
  canvas.width = s.width;
  canvas.height = s.height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, s.width, s.height);
  bmp.close();
  const blob = await new Promise<Blob>((ok, ko) =>
    canvas.toBlob((b) => (b ? ok(b) : ko(new Error('jpeg'))), 'image/jpeg', s.quality),
  );
  return { uri: URL.createObjectURL(blob), blob };
}

/** Riquadro "Fotografa lo scontrino": l'input vero è nascosto e lo apre il tocco sul riquadro. */
export function useReceiptPicker(onPicked: (r: Receipt) => void): {
  open(gallery?: boolean): void;
  input: ReactElement;
} {
  const ref = useRef<HTMLInputElement | null>(null);
  const input = createElement('input', {
    ref,
    type: 'file',
    accept: 'image/*',
    capture: 'environment',
    'data-testid': TID.receiptInput,
    style: { display: 'none' },
    onChange: (e: { target: HTMLInputElement }) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) void compress(f).then(onPicked);
    },
  });
  return {
    open: () => ref.current?.click(),
    input,
  };
}
