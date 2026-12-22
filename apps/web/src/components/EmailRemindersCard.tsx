import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Alert, Card, CardContent, Stack, Switch, Typography } from '@mui/material';
import MailOutlineIcon from '@mui/icons-material/MailOutline';
import { useTranslation } from 'react-i18next';
import { currentLanguage } from '../i18n/resolve-language';
import { useEmailSubscription, useSetEmailSubscription } from '../queries';
import { SoftBadge } from './ui/SoftBadge';

/** Every reminder email links here (/profile#email-reminders) to be turned off. */
const ANCHOR = 'email-reminders';

// Profile-page switch for reminder emails. Hidden while the server does not send them.
export function EmailRemindersCard() {
  const { t, i18n } = useTranslation(['push']);
  const { hash } = useLocation();
  const { data } = useEmailSubscription();
  const { mutate, isPending, isError } = useSetEmailSubscription();
  const card = useRef<HTMLDivElement>(null);
  const lang = currentLanguage(i18n.language);
  const available = data?.available ?? false;

  useEffect(() => {
    if (available && hash === `#${ANCHOR}`) card.current?.scrollIntoView({ block: 'center' });
  }, [available, hash]);

  // The app language is picked on this same page: letters follow it.
  const savedLang = data?.lang;
  useEffect(() => {
    if (savedLang && savedLang !== lang) mutate(lang);
  }, [savedLang, lang, mutate]);

  if (!data?.available) return null;

  return (
    <Card id={ANCHOR} ref={card}>
      <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
          <SoftBadge size={36}><MailOutlineIcon sx={{ fontSize: 20 }} /></SoftBadge>
          <Typography variant="h6" sx={{ flex: 1 }}>{t('push:emailTitle')}</Typography>
          <Switch checked={data.enabled} disabled={isPending} onChange={(_, on) => mutate(on ? lang : null)}
            inputProps={{ 'aria-label': t('push:emailSwitch') }} />
        </Stack>
        <Typography color="text.secondary">{t('push:emailBody')}</Typography>
        <Typography variant="body2" sx={{ mt: 1, fontWeight: 700, overflowWrap: 'anywhere' }}>{t('push:emailTo', { email: data.email })}</Typography>
        {isError ? <Alert severity="error" sx={{ mt: 2 }}>{t('push:emailFailed')}</Alert> : null}
      </CardContent>
    </Card>
  );
}
