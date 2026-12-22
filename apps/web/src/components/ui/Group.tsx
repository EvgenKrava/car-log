import { Children, type ReactNode } from 'react';
import { Box, ButtonBase, Card, Collapse, Stack, Typography, useTheme } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';
import { modeColors } from '../../theme';
import { tokens } from '../../theme/tokens';
import { categoryColor, categoryTint } from '../../lib/event-category';

const TILE = 40;
const ROW_PADDING = 14;
const ROW_GAP = 12;

// A titled card of rows separated by hairlines that start after the icon.
export function Group({ title, aside, children }: { title?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Box component="section">
      {title ? (
        <Stack direction="row" alignItems="baseline" justifyContent="space-between" spacing={2} sx={{ px: 0.5, mb: 1 }}>
          <Typography component="h2" sx={{ fontSize: 18, lineHeight: '24px', fontWeight: 900, letterSpacing: '-0.01em' }}>{title}</Typography>
          {aside ? <Typography component="span" variant="body2" color="text.secondary" sx={{ fontWeight: 700, flexShrink: 0 }}>{aside}</Typography> : null}
        </Stack>
      ) : null}
      <Card>
        {Children.toArray(children).map((child, i) => (
          <Box
            key={i}
            sx={i === 0 ? undefined : {
              position: 'relative',
              '&::before': {
                content: '""', position: 'absolute', top: 0, right: 0, left: ROW_PADDING + TILE + ROW_GAP,
                borderTop: 1, borderColor: 'divider', zIndex: 1, pointerEvents: 'none',
              },
            }}
          >
            {child}
          </Box>
        ))}
      </Card>
    </Box>
  );
}

// Icon on a light tint of its own colour.
export function IconTile({ icon: Icon, color, size = TILE, label }: { icon: SvgIconComponent; color: string; size?: number; label?: string }) {
  const { palette } = useTheme();
  return (
    <Box
      {...(label ? { role: 'img', 'aria-label': label, title: label } : { 'aria-hidden': true })}
      sx={{
        width: size, height: size, borderRadius: `${Math.round(size * 0.35)}px`, flexShrink: 0,
        display: 'grid', placeItems: 'center',
        color: categoryColor(color, palette.mode), bgcolor: categoryTint(color, palette.mode),
      }}
    >
      <Icon sx={{ fontSize: Math.round(size * 0.55) }} />
    </Box>
  );
}

export function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <Box aria-hidden sx={{ height: 6, borderRadius: 999, overflow: 'hidden', bgcolor: (theme) => modeColors(theme).fill }}>
      <Box sx={{ height: 1, borderRadius: 999, bgcolor: color, width: `${Math.round(value * 100)}%` }} />
    </Box>
  );
}

type GroupRowProps = {
  icon: SvgIconComponent;
  color: string;
  iconLabel?: string;
  title: string;
  subtitle?: ReactNode;
  subtitleColor?: string;
  value?: ReactNode;
  valueColor?: string;
  progress?: ReactNode;
  onClick?: () => void;
  // Details shown under the row; the row itself becomes the toggle.
  expanded?: boolean;
  children?: ReactNode;
};

export function GroupRow({
  icon, color, iconLabel, title, subtitle, subtitleColor = 'text.secondary', value, valueColor = 'text.primary',
  progress, onClick, expanded, children,
}: GroupRowProps) {
  const body = (
    <>
      <IconTile icon={icon} color={color} label={iconLabel} />
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
        <Typography sx={{ fontSize: 16, lineHeight: '21px', fontWeight: 800, overflowWrap: 'anywhere' }}>{title}</Typography>
        {subtitle ? (
          <Typography sx={{ fontSize: 13, lineHeight: '18px', fontWeight: 700, color: subtitleColor }}>{subtitle}</Typography>
        ) : null}
        {progress ? <Box sx={{ mt: 0.75 }}>{progress}</Box> : null}
      </Box>
      {value ? (
        <Box sx={{ flexShrink: 0, fontSize: 15, fontWeight: 800, color: valueColor, display: 'flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap' }}>
          {value}
        </Box>
      ) : null}
    </>
  );
  const layout = {
    width: 1, minHeight: 60, px: `${ROW_PADDING}px`, py: 1.25, gap: `${ROW_GAP}px`,
    display: 'flex', alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left', font: 'inherit',
  } as const;

  return (
    <>
      {onClick ? (
        <ButtonBase
          onClick={onClick}
          {...(children !== undefined ? { 'aria-expanded': Boolean(expanded) } : {})}
          sx={{ ...layout, '@media (hover: hover)': { '&:hover': { bgcolor: 'action.hover' } }, '&.Mui-focusVisible': { bgcolor: 'action.focus' } }}
        >
          {body}
        </ButtonBase>
      ) : <Box sx={layout}>{body}</Box>}
      {children !== undefined ? (
        <Collapse in={Boolean(expanded)} timeout={tokens.motion.duration.base} unmountOnExit>
          <Box sx={{ pl: `${ROW_PADDING + TILE + ROW_GAP}px`, pr: `${ROW_PADDING}px`, pb: 2, pt: 0.25 }}>{children}</Box>
        </Collapse>
      ) : null}
    </>
  );
}
