import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { modeColors } from '../../theme';

// An icon in a soft orange rounded square: the accent for things without a category colour.
export function SoftBadge({ size = 64, children }: { size?: number; children: ReactNode }) {
  return (
    <Box aria-hidden sx={{
      width: size, height: size, borderRadius: `${Math.round(size * 0.35)}px`, flexShrink: 0, display: 'grid', placeItems: 'center',
      color: (theme) => modeColors(theme).accentText, bgcolor: (theme) => modeColors(theme).soft,
    }}>
      {children}
    </Box>
  );
}
