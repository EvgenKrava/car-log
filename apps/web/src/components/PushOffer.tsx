import { useState } from 'react';
import { Button, Card, CardContent, Snackbar, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { usePush } from '../lib/use-push';

const DISMISS_KEY = 'carlog.pushOfferDismissed';

// Above the reminders list, for someone whose reminders would otherwise stay silent on
// this device. Asked until answered once; the switch itself stays in the profile.
export function PushOffer() {
  const { t } = useTranslation(['push']);
  const { state, busy, failed, enable } = usePush();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const [asked, setAsked] = useState(false);
  const [doneClosed, setDoneClosed] = useState(false);

  const dismiss = () => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); };
  const accept = () => { setAsked(true); enable(); };

  const needsInstall = state === 'needs_install';
  // Refused in the browser's own prompt just now: say how to undo it, once.
  const blocked = state === 'blocked' && asked;
  const visible = !dismissed && (state === 'off' || needsInstall || blocked);

  return (
    <>
      {visible ? (
        <Card>
          <CardContent sx={{ '&:last-child': { pb: 2 } }}>
            <Typography sx={{ fontWeight: 700 }}>{t('push:pushOffer')}</Typography>
            {needsInstall || blocked ? (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                {t(blocked ? 'push:pushDenied' : 'push:pushIosInstall')}
              </Typography>
            ) : null}
            {failed && state === 'off' ? <Typography variant="body2" color="error" sx={{ mt: 1 }}>{t('push:pushFailed')}</Typography> : null}
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
              {state === 'off' ? (
                <Button variant="contained" size="small" onClick={accept} disabled={busy}>{t('push:pushEnable')}</Button>
              ) : null}
              <Button size="small" onClick={dismiss}>{t(state === 'off' ? 'push:pushOfferDismiss' : 'push:pushDismiss')}</Button>
            </Stack>
          </CardContent>
        </Card>
      ) : null}
      <Snackbar open={asked && state === 'on' && !doneClosed} autoHideDuration={4000} onClose={() => setDoneClosed(true)}
        message={t('push:pushEnabled')} />
    </>
  );
}
