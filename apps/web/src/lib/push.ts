import type { Language as AppLanguage } from '../i18n/resolve-language';
import { savePushSubscription, deletePushSubscription } from '../api-client';
import { isIOS } from './install-mode';

// Set when the person turned push off here. The browser permission stays granted, so
// without it refreshPushSubscription would subscribe the device again on the next visit.
const OFF_KEY = 'carlog.pushOff';

// Standard VAPID key conversion: the server hands us a URL-safe base64 public key;
// PushManager.subscribe wants it as a raw Uint8Array.
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
}

/** `needs_install`: iPhone Safari, where push works only from the Home Screen app. */
export type PushState = 'on' | 'off' | 'blocked' | 'needs_install' | 'unsupported';

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return isIOS() ? 'needs_install' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'default') return 'off';
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ? 'on' : 'off';
}

function toSubscriptionJson(sub: PushSubscription): { endpoint: string; keys: { p256dh: string; auth: string } } {
  const json = sub.toJSON();
  const endpoint = json.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!endpoint || !p256dh || !auth) throw new Error('Incomplete push subscription');
  return { endpoint, keys: { p256dh, auth } };
}

// Must be called synchronously from a user-gesture handler (click) — on iOS Safari,
// Notification.requestPermission() called from a useEffect or after an await silently
// resolves to 'default' forever, never showing the native prompt.
export async function subscribeToPush(token: string, lang: AppLanguage): Promise<void> {
  if (!pushSupported()) throw new Error('Push not supported');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(`Permission ${permission}`);
  const registration = await navigator.serviceWorker.ready;
  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
  });
  try {
    await savePushSubscription(token, toSubscriptionJson(subscription), lang);
  } catch (err) {
    // Unknown to the server, it would look switched on here and never receive anything.
    await subscription.unsubscribe();
    throw err;
  }
  localStorage.removeItem(OFF_KEY);
}

// Called once on auth (permission already granted from a prior subscribe) to keep the
// server's copy of the subscription fresh — re-subscribing is a no-op if the browser's
// existing subscription is still valid, and re-POSTs it so the row's TTL is refreshed.
export async function refreshPushSubscription(token: string, lang: AppLanguage): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted' || localStorage.getItem(OFF_KEY) === '1') return;
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }
  await savePushSubscription(token, toSubscriptionJson(subscription), lang);
}

export async function unsubscribeFromPush(token: string): Promise<void> {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  // The server first: if that fails, the switch stays on and can be tried again.
  await deletePushSubscription(token, subscription.endpoint);
  localStorage.setItem(OFF_KEY, '1');
  await subscription.unsubscribe();
}
