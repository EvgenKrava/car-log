import { useState } from 'react';
import { Button, Card, CardContent, Snackbar, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { currentLanguage } from '../i18n/resolve-language';
import { pushSupported } from '../lib/push';
import { useEmailSubscription, useSetEmailSubscription } from '../queries';

const DISMISS_KEY = 'carlog.emailOfferDismissed';

// Under the reminders list, for someone notifications do not reach on this device. Asked
// until answered once; the switch itself stays in the profile.
export function EmailRemindersOffer() {
  const { t, i18n } = useTranslation(['push']);
  const { data } = useEmailSubscription();
  const { mutate, isPending, isError } = useSetEmailSubscription();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const [doneOpen, setDoneOpen] = useState(false);

  const dismiss = () => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); };
  const accept = () => mutate(currentLanguage(i18n.language), { onSuccess: () => setDoneOpen(true) });

  const pushOn = pushSupported() && Notification.permission === 'granted';
  const visible = data?.available && !data.enabled && !dismissed && !pushOn;

  return (
    <>
      {visible ? (
        <Card>
          <CardContent sx={{ '&:last-child': { pb: 2 } }}>
            <Typography sx={{ fontWeight: 700 }}>{t('push:emailOffer')}</Typography>
            {isError ? <Typography variant="body2" color="error" sx={{ mt: 1 }}>{t('push:emailFailed')}</Typography> : null}
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
              <Button variant="contained" size="small" onClick={accept} disabled={isPending}>{t('push:emailOfferAccept')}</Button>
              <Button size="small" onClick={dismiss}>{t('push:emailOfferDismiss')}</Button>
            </Stack>
          </CardContent>
        </Card>
      ) : null}
      <Snackbar open={doneOpen} autoHideDuration={5000} onClose={() => setDoneOpen(false)}
        message={t('push:emailOn', { email: data?.email })} />
    </>
  );
}
