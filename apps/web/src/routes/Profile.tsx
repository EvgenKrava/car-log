import { chooseLanguage } from '../i18n';
import { currentLanguage, type Language } from '../i18n/resolve-language';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Avatar, Box, Button, Card, CardContent, Container, Link, Stack, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import SettingsBrightnessIcon from '@mui/icons-material/SettingsBrightness';
import TuneIcon from '@mui/icons-material/Tune';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import LogoutIcon from '@mui/icons-material/Logout';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { useAuth } from '../auth';
import { AppShell } from '../components/ui/AppShell';
import { PageHeader } from '../components/ui/PageHeader';
import { SoftBadge } from '../components/ui/SoftBadge';
import { tokens } from '../theme/tokens';
import { useThemeMode, type ThemeMode } from '../lib/theme-mode';
import { isStandalone } from '../lib/install-mode';
import { GARAGE_PATH } from '../lib/paths';
import { ChangePasswordDialog } from '../components/ChangePasswordDialog';
import { DeleteAccountDialog } from '../components/DeleteAccountDialog';
import { EnableNotificationsCard } from '../components/EnableNotificationsCard';
import { EmailRemindersCard } from '../components/EmailRemindersCard';

// A setting row: label on the left, control on the right; stacks on phones so
// the toggle groups never overflow at 360px.
function SettingRow({ label, control }: { label: string; control: React.ReactNode }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      justifyContent="space-between"
      alignItems={{ xs: 'flex-start', sm: 'center' }}
      spacing={1}
      sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0, pb: 0 } }}
    >
      <Typography color="text.secondary">{label}</Typography>
      {control}
    </Stack>
  );
}

// Section header inside a card: an icon on the soft accent beside the title.
function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
      <SoftBadge size={36}>{icon}</SoftBadge>
      <Typography variant="h6">{title}</Typography>
    </Stack>
  );
}

const THEME_OPTIONS: { value: ThemeMode; icon: React.ReactNode; labelKey: string }[] = [
  { value: 'system', icon: <SettingsBrightnessIcon sx={{ fontSize: 18 }} />, labelKey: 'common:themeSystem' },
  { value: 'light', icon: <LightModeIcon sx={{ fontSize: 18 }} />, labelKey: 'common:themeLight' },
  { value: 'dark', icon: <DarkModeIcon sx={{ fontSize: 18 }} />, labelKey: 'common:themeDark' },
];

export function Profile() {
  const { t, i18n } = useTranslation(['common', 'auth']);
  const { email, signOut, isFederated } = useAuth();
  const navigate = useNavigate();
  const { mode, setMode } = useThemeMode();
  const [pwOpen, setPwOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const lang = currentLanguage(i18n.language);
  const initial = (email?.[0] ?? '?').toUpperCase();

  const setLang = (code: Language) => {
    void chooseLanguage(code);
    document.documentElement.lang = code;
  };

  const standalone = isStandalone();

  return (
    <AppShell>
      <PageHeader title={t('common:profile')} onBack={() => navigate(GARAGE_PATH)} />
      <Container maxWidth="sm" sx={{ py: 3 }}>
        <Stack spacing={2}>
          <Card sx={{ bgcolor: 'primary.main', color: 'primary.contrastText' }}>
            <CardContent sx={{ p: { xs: 2.5, sm: 3 }, '&:last-child': { pb: { xs: 2.5, sm: 3 } } }}>
              <Stack direction="row" spacing={2} alignItems="center">
                <Avatar sx={{ width: 64, height: 64, fontSize: 28, fontWeight: 900, bgcolor: tokens.color.onAccent, color: '#FFFFFF' }}>
                  {initial}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 800, color: tokens.color.onAccentMuted }}>{t('common:account')}</Typography>
                  <Typography sx={{ fontSize: 18, lineHeight: '24px', fontWeight: 900, overflowWrap: 'anywhere' }}>{email ?? '—'}</Typography>
                </Box>
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
              <SectionTitle icon={<TuneIcon sx={{ fontSize: 20 }} />} title={t('common:settings')} />

              <SettingRow
                label={t('common:theme')}
                control={
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={mode}
                    onChange={(_, v: ThemeMode | null) => { if (v) setMode(v); }}
                    aria-label={t('common:theme')}
                  >
                    {THEME_OPTIONS.map((o) => (
                      <ToggleButton key={o.value} value={o.value} sx={{ px: 1.5, gap: 0.75, textTransform: 'none', '@media (max-width:379px)': { '& .MuiSvgIcon-root': { display: 'none' } } }}>
                        {o.icon}
                        {t(o.labelKey)}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                }
              />

              <SettingRow
                label={t('common:language')}
                control={
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={lang}
                    onChange={(_, v: Language | null) => { if (v) setLang(v); }}
                    aria-label={t('common:language')}
                  >
                    <ToggleButton value="en" sx={{ px: 2, textTransform: 'none' }}>{t('common:languageEnglish')}</ToggleButton>
                    <ToggleButton value="uk" sx={{ px: 2, textTransform: 'none' }}>{t('common:languageUkrainian')}</ToggleButton>
                    <ToggleButton value="ru" sx={{ px: 2, textTransform: 'none' }}>{t('common:languageRussian')}</ToggleButton>
                  </ToggleButtonGroup>
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
              <SectionTitle icon={<InstallMobileIcon sx={{ fontSize: 20 }} />} title={t('common:app')} />
              <SettingRow
                label={t('common:installApp')}
                control={
                  <Typography sx={{ fontWeight: 500 }}>
                    {standalone ? t('common:installed') : t('common:notInstalled')}
                  </Typography>
                }
              />
            </CardContent>
          </Card>

          <EnableNotificationsCard />
          <EmailRemindersCard />

          {/* Account card renders for everyone: password change only applies to email
              sign-ins, but account deletion is available to federated users too. */}
          <Card>
            <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
              <SectionTitle icon={<LockOutlinedIcon sx={{ fontSize: 20 }} />} title={t('common:account')} />
              {!isFederated && (
                <SettingRow
                  label={t('auth:changePassword')}
                  control={
                    <Button variant="outlined" size="small" startIcon={<LockOutlinedIcon sx={{ fontSize: 18 }} />}
                      onClick={() => setPwOpen(true)}>
                      {t('auth:changePassword')}
                    </Button>
                  }
                />
              )}
              <SettingRow
                label={t('auth:deleteAccount')}
                control={
                  <Button variant="outlined" color="error" size="small" startIcon={<DeleteOutlineIcon sx={{ fontSize: 18 }} />}
                    onClick={() => setDelOpen(true)}>
                    {t('auth:deleteAccount')}
                  </Button>
                }
              />
            </CardContent>
          </Card>
          {!isFederated && <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />}
          <DeleteAccountDialog open={delOpen} onClose={() => setDelOpen(false)} />

          {/* Sign out gets its own quiet, full-width action instead of hiding
              in the header menu only. */}
          <Button
            color="error"
            variant="outlined"
            startIcon={<LogoutIcon />}
            onClick={() => void signOut()}
            sx={{ alignSelf: { xs: 'stretch', sm: 'center' }, px: 4 }}
          >
            {t('common:signOut')}
          </Button>
          <Stack direction="row" spacing={2} justifyContent="center">
            <Link href="/privacy" variant="caption" color="text.secondary">{t('auth:privacy')}</Link>
            <Link href="/terms" variant="caption" color="text.secondary">{t('auth:terms')}</Link>
          </Stack>
        </Stack>
      </Container>
    </AppShell>
  );
}