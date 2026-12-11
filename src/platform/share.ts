import { isNative } from './native';

/**
 * Getting files and text off the phone. Kept in one place so the Android app
 * (stage 5) can swap in its own share sheet and file saving.
 */

export type ShareResult = 'shared' | 'cancelled' | 'unsupported' | 'failed';

export function canShareFiles(files: File[]): boolean {
  if (isNative()) return true;
  try {
    return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch {
    return false;
  }
}

/** Opens the phone's share sheet (Mail, Messages, Save to Files…) with the files attached. */
export async function shareFiles(files: File[], title: string, text: string): Promise<ShareResult> {
  if (isNative()) return (await import('./native-share')).nativeShare(files, title, text);
  if (!canShareFiles(files)) return 'unsupported';
  try {
    await navigator.share({ files, title, text });
    return 'shared';
  } catch (err) {
    return (err as Error)?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

/**
 * Saves a file: a browser download on the web. The Android app has no downloads,
 * so there it opens the share sheet, where "Drive" or "Files" saves it.
 */
export async function saveFile(file: File): Promise<'saved' | 'shared' | 'cancelled' | 'failed'> {
  if (isNative()) {
    const r = await (await import('./native-share')).nativeShare([file], file.name, '');
    return r === 'shared' ? 'shared' : r;
  }
  return downloadFile(file) ? 'saved' : 'failed';
}

function downloadFile(file: File): boolean {
  try {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older phones: copy through a hidden text box.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function mailtoHref(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
