import { type ReactNode } from 'react';
import { Stack, Typography } from '@mui/material';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCarOutlined';
import { SoftBadge } from './SoftBadge';

export function EmptyState({
  title, description, action,
}: { title: string; description?: string; action?: ReactNode }) {
  return (
    <Stack alignItems="center" spacing={2} sx={{ py: 6, px: 2, textAlign: 'center' }}>
      <SoftBadge><DirectionsCarIcon fontSize="large" /></SoftBadge>
      <Typography variant="h6">{title}</Typography>
      {description ? <Typography color="text.secondary">{description}</Typography> : null}
      {action}
    </Stack>
  );
}
