// Foto dello scontrino su Android (02 Foto scontrino: expo-image-picker + expo-image-manipulator; M-14: tocco =
// fotocamera, tieni premuto = galleria). JPEG con lato lungo 1600 px e qualità 0.7 (compressReceipt, TC-387); il JPEG
// resta in base64 nella coda SQLite finché non è caricato (12).
import { compressReceipt } from '@ephorax/shared';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { Receipt } from './receipt-body';
export type { Receipt } from './receipt-body';

async function pick(gallery: boolean): Promise<Receipt | null> {
  const perm = gallery
    ? await ImagePicker.requestMediaLibraryPermissionsAsync()
    : await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted && !gallery) return pick(true);
  const res = gallery
    ? await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 })
    : await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  const a = res.canceled ? null : res.assets[0];
  if (!a) return null;
  const s = compressReceipt({ width: a.width, height: a.height });
  const out = await manipulateAsync(
    a.uri,
    s.width !== a.width ? [{ resize: { width: s.width, height: s.height } }] : [],
    {
      compress: s.quality,
      format: SaveFormat.JPEG,
      base64: true,
    },
  );
  return { uri: out.uri, base64: out.base64 };
}

export function useReceiptPicker(onPicked: (r: Receipt) => void): { open(gallery?: boolean): void; input: null } {
  return {
    open: (gallery = false) => void pick(gallery).then((r) => r && onPicked(r)),
    input: null,
  };
}
