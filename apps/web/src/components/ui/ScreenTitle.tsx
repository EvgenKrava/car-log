import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';

// The large heading a tab opens with. `overline` says which car the tab belongs to.
export function ScreenTitle({ title, overline, actions }: { title: string; overline?: string; actions?: ReactNode }) {
  return (
    <Stack direction="row" alignItems="flex-end" justifyContent="space-between" spacing={2} sx={{ px: 0.5, minHeight: 44 }}>
      <Box sx={{ minWidth: 0 }}>
        {overline ? <Typography noWrap variant="body2" color="text.secondary" sx={{ fontWeight: 800 }}>{overline}</Typography> : null}
        <Typography component="h1" variant="h4" noWrap>{title}</Typography>
      </Box>
      {actions ? <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>{actions}</Stack> : null}
    </Stack>
  );
}
