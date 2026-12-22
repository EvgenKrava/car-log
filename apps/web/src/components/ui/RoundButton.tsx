import { IconButton, type IconButtonProps } from '@mui/material';

// A 44px round button on the surface colour, for screen titles and rows of actions.
export function RoundButton({ sx, ...props }: IconButtonProps) {
  return (
    <IconButton
      {...props}
      sx={[
        { width: 44, height: 44, flexShrink: 0, bgcolor: 'background.paper', color: 'text.primary', '&:hover': { bgcolor: 'background.paper', opacity: 0.85 } },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
