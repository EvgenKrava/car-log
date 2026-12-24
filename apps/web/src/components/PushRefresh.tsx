import { currentLanguage } from '../i18n/resolve-language';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth';
import { refreshPushSubscription } from '../lib/push';

// Silently re-syncs an already-granted push subscription with the server once per
// sign-in and on a language change (a fresh row + refreshed TTL, pushes in that language) — NOT on every proactive token refresh, which
// would re-POST hourly for no reason. Runs at the app shell rather than inside
// AuthProvider itself so the provider stays free of feature-specific side effects.
// Renders nothing.
export function PushRefresh() {
  const { status, accessToken } = useAuth();
  const { i18n } = useTranslation();
  const syncedLang = useRef<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated' || !accessToken) {
      if (status === 'unauthenticated') syncedLang.current = null;
      return;
    }
    const lang = currentLanguage(i18n.language);
    if (syncedLang.current === lang) return;
    syncedLang.current = lang;
    void refreshPushSubscription(accessToken, lang);
  }, [status, accessToken, i18n.language]);

  return null;
}
