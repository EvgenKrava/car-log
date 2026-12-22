import type { ReactNode } from 'react';
import { Badge, Box, Button, ButtonBase, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import type { SvgIconComponent } from '@mui/icons-material';
import AddIcon from '@mui/icons-material/Add';
import CarIcon from '@mui/icons-material/DirectionsCarOutlined';
import HistoryIcon from '@mui/icons-material/History';
import BellIcon from '@mui/icons-material/NotificationsNone';
import ChatIcon from '@mui/icons-material/ChatBubbleOutline';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import { useTranslation } from 'react-i18next';
import { GARAGE_PATH } from '../../lib/paths';
import { modeColors } from '../../theme';
import { tokens } from '../../theme/tokens';

export const TAB_KEYS = ['car', 'history', 'reminders', 'chat'] as const;
export type TabKey = (typeof TAB_KEYS)[number];

const TABS: Record<TabKey, { labelKey: string; Icon: SvgIconComponent }> = {
  car: { labelKey: 'vehicle:tabCar', Icon: CarIcon },
  history: { labelKey: 'vehicle:tabHistory', Icon: HistoryIcon },
  reminders: { labelKey: 'vehicle:tabReminders', Icon: BellIcon },
  chat: { labelKey: 'vehicle:tabChat', Icon: ChatIcon },
};

export type DueCount = { overdue: number; dueSoon: number };

type CarNavProps = {
  tab: TabKey;
  onTab: (tab: TabKey) => void;
  onAdd: () => void;
  addLabel: string;
  due: DueCount;
};

function TabIcon({ tab, due }: { tab: TabKey; due: DueCount }) {
  const { Icon } = TABS[tab];
  if (tab !== 'reminders') return <Icon />;
  return (
    <Badge badgeContent={due.overdue + due.dueSoon} color={due.overdue ? 'error' : 'warning'} max={99}>
      <Icon />
    </Badge>
  );
}

// Phones and small tablets: a full-width tab bar with the add button raised in the middle.
// The right pair is split 1.2 : 0.8 because "Напоминания" is the longest label by far.
export function BottomNav({ tab, onTab, onAdd, addLabel, due }: CarNavProps) {
  const { t } = useTranslation(['vehicle']);
  const item = (key: TabKey) => {
    const active = key === tab;
    return (
      <ButtonBase
        key={key}
        onClick={() => onTab(key)}
        aria-current={active ? 'page' : undefined}
        disableRipple
        sx={{
          flexDirection: 'column', gap: 0.5, minWidth: 0, height: 62,
          color: (theme) => (active ? modeColors(theme).accentText : 'text.secondary'),
          '&.Mui-focusVisible > :first-of-type': { outline: '2px solid currentColor' },
        }}
      >
        <Box sx={{
          width: 54, height: 32, borderRadius: 999, display: 'grid', placeItems: 'center',
          bgcolor: (theme) => (active ? modeColors(theme).soft : 'transparent'),
          transition: `background-color ${tokens.motion.duration.fast}ms`,
        }}>
          <TabIcon tab={key} due={due} />
        </Box>
        <Box component="span" sx={{ fontSize: { xs: 10.5, sm: 12 }, lineHeight: '14px', fontWeight: 800, whiteSpace: 'nowrap' }}>
          {t(TABS[key].labelKey)}
        </Box>
      </ButtonBase>
    );
  };
  return (
    <Box
      component="nav"
      aria-label={t('vehicle:sections')}
      sx={{
        display: { xs: 'block', md: 'none' },
        position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: (theme) => theme.zIndex.appBar,
        bgcolor: (theme) => modeColors(theme).bar, borderTop: 1, borderColor: 'divider',
        pb: 'env(safe-area-inset-bottom)', pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)',
      }}
    >
      <Box sx={{
        maxWidth: 560, mx: 'auto', px: 0.5, pt: 0.5, height: 70,
        display: 'grid', gridTemplateColumns: '1fr 1fr 66px 1.2fr 0.8fr', alignItems: 'start',
      }}>
        {item('car')}
        {item('history')}
        <ButtonBase
          onClick={onAdd}
          aria-label={addLabel}
          sx={{
            justifySelf: 'center', width: 58, height: 58, mt: '-22px', borderRadius: '50%',
            bgcolor: 'primary.main', color: 'primary.contrastText',
            boxShadow: (theme) => `0 0 0 5px ${theme.palette.background.default}`,
            transition: `transform ${tokens.motion.duration.fast}ms ${tokens.motion.easing.standard}`,
            '&:active': { transform: 'scale(0.95)' },
            '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'text.primary' },
          }}
        >
          <AddIcon sx={{ fontSize: 30 }} />
        </ButtonBase>
        {item('reminders')}
        {item('chat')}
      </Box>
    </Box>
  );
}

function SideItem({ icon, label, active, ...rest }: {
  icon: ReactNode; label: string; active?: boolean;
} & ({ onClick: () => void } | { component: typeof RouterLink; to: string })) {
  return (
    <ButtonBase
      {...rest}
      aria-current={active ? 'page' : undefined}
      sx={{
        width: 1, height: 46, px: 1.75, gap: 1.5, borderRadius: '14px', justifyContent: 'flex-start',
        fontSize: 16, fontWeight: 800, fontFamily: 'inherit',
        color: (theme) => (active ? modeColors(theme).accentText : 'text.primary'),
        bgcolor: (theme) => (active ? modeColors(theme).soft : 'transparent'),
        '&:hover': { bgcolor: (theme) => (active ? modeColors(theme).soft : theme.palette.action.hover) },
        '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: -2 },
        '& .MuiSvgIcon-root': { color: active ? 'inherit' : 'text.secondary' },
      }}
    >
      {icon}
      {label}
    </ButtonBase>
  );
}

// Desktop: the same tabs in a column, with the add button on top.
export function SideNav({ tab, onTab, onAdd, addLabel, due }: CarNavProps) {
  const { t } = useTranslation(['vehicle', 'common']);
  return (
    <Box
      component="nav"
      aria-label={t('vehicle:sections')}
      sx={{
        display: { xs: 'none', md: 'flex' }, flexDirection: 'column', gap: 2, flexShrink: 0,
        width: 232, height: '100vh', position: 'sticky', top: 0, px: 1.75, py: 3, overflowY: 'auto',
        bgcolor: (theme) => modeColors(theme).bar, borderRight: 1, borderColor: 'divider',
      }}
    >
      <Stack component={RouterLink} to={GARAGE_PATH} direction="row" alignItems="center" spacing={1.25}
        sx={{ px: 1.25, py: 0.5, color: 'text.primary', textDecoration: 'none' }}>
        <Box sx={{ width: 32, height: 32, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: 'primary.main', color: 'primary.contrastText' }}>
          <CarIcon sx={{ fontSize: 20 }} />
        </Box>
        <Typography component="span" sx={{ fontWeight: 900 }}>{t('common:appName')}</Typography>
      </Stack>
      <Button variant="contained" size="large" startIcon={<AddIcon />} onClick={onAdd} aria-label={addLabel}>{t('common:add')}</Button>
      <Stack spacing={0.5}>
        {TAB_KEYS.map((key) => (
          <SideItem key={key} icon={<TabIcon tab={key} due={due} />} label={t(TABS[key].labelKey)} active={key === tab} onClick={() => onTab(key)} />
        ))}
        <SideItem icon={<SettingsIcon />} label={t('common:settings')} component={RouterLink} to="/profile" />
      </Stack>
    </Box>
  );
}
