import { Alert, Card, CardContent, Stack, Switch, Typography } from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import { useTranslation } from 'react-i18next';
import { SoftBadge } from './ui/SoftBadge';
import { usePush } from '../lib/use-push';

// Profile-page switch for push on this device. Hidden only where push cannot work at all.
export function EnableNotificationsCard() {
  const { t } = useTranslation(['push']);
  const { state, busy, failed, enable, disable } = usePush();

  if (!state || state === 'unsupported') return null;
  const switchable = state === 'on' || state === 'off';

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
          <SoftBadge size={36}><NotificationsActiveIcon sx={{ fontSize: 20 }} /></SoftBadge>
          <Typography variant="h6" sx={{ flex: 1 }}>{t('push:pushTitle')}</Typography>
          {switchable ? (
            <Switch checked={state === 'on'} disabled={busy} onChange={(_, on) => (on ? enable() : disable())}
              inputProps={{ 'aria-label': t('push:pushSwitch') }} />
          ) : null}
        </Stack>
        <Typography color="text.secondary">{t('push:pushBody')}</Typography>
        {switchable ? null : (
          <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 700 }}>
            {t(state === 'blocked' ? 'push:pushDenied' : 'push:pushIosInstall')}
          </Typography>
        )}
        {failed && switchable ? <Alert severity="error" sx={{ mt: 2 }}>{t('push:pushFailed')}</Alert> : null}
      </CardContent>
    </Card>
  );
}
