import { isNative } from './native';

/** Saves the app on the phone for offline use (web only; the Android app has its files built in). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || isNative() || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' }).catch(() => {});
  });
}
