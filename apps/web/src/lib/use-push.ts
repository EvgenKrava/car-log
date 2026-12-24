import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { currentLanguage } from '../i18n/resolve-language';
import { getPushState, subscribeToPush, unsubscribeFromPush, type PushState } from './push';

/** Push on this device: whether it is on, and turning it on and off. */
export function usePush() {
  const { t, i18n } = useTranslation(['push']);
  const { accessToken } = useAuth();
  const [state, setState] = useState<PushState | undefined>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => { void getPushState().then(setState); }, []);

  const run = (action: Promise<void>) => {
    setBusy(true);
    setFailed(false);
    action
      .catch(() => setFailed(true))
      .then(getPushState)
      .then(setState)
      .finally(() => setBusy(false));
  };

  // Call straight from a click handler: iOS shows the permission prompt only then.
  const enable = () => {
    if (!accessToken) return;
    run(subscribeToPush(accessToken, currentLanguage(i18n.language)).then(async () => {
      // A first notification right away shows that the phone itself lets CarLog through.
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification('CarLog', { body: t('push:pushWelcome'), icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' });
    }));
  };
  const disable = () => { if (accessToken) run(unsubscribeFromPush(accessToken)); };

  return { state, busy, failed, enable, disable };
}
