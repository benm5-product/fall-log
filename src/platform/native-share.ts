// Android/iOS app only (loaded on demand, never on the web): the phone's own share sheet.
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function nativeShare(files: File[], title: string, text: string): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    const uris: string[] = [];
    for (const f of files) {
      const { uri } = await Filesystem.writeFile({ path: f.name, data: await toBase64(f), directory: Directory.Cache });
      uris.push(uri);
    }
    await Share.share({ title, text, files: uris, dialogTitle: title });
    return 'shared';
  } catch (err) {
    return /cancel/i.test(String((err as Error)?.message ?? err)) ? 'cancelled' : 'failed';
  }
}
