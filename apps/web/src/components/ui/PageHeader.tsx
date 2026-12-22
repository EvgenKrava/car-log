import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppBar, Box, IconButton, Toolbar, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { UserMenu } from './UserMenu';

export function PageHeader({
  title, onBack, actions,
}: { title: string; onBack?: () => void; actions?: ReactNode }) {
  const { t } = useTranslation(['common']);
  return (
    <AppBar position="sticky">
      <Toolbar>
        {onBack ? (
          <IconButton edge="start" onClick={onBack} aria-label={t('common:back')} sx={{ mr: 1 }}>
            <ArrowBackIcon />
          </IconButton>
        ) : null}
        <Typography component="h1" noWrap sx={{ flexGrow: 1, fontSize: 20, fontWeight: 900, letterSpacing: '-0.01em' }}>{title}</Typography>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {actions}
          <UserMenu />
        </Box>
      </Toolbar>
    </AppBar>
  );
}
