import { Box } from '@mui/material';

const BODY = '#FFF8F1';
const SHADE = '#F3D9C6';
const DARK = '#2A2140';

// A generic car that stands on the bottom edge of the orange area. Cars have no photo or
// body type, so every car gets the same drawing. Decorative: the name is always beside it.
export function CarDrawing({ width }: { width: number | string | Record<string, number | string> }) {
  return (
    <Box component="svg" viewBox="0 0 320 114" aria-hidden sx={{ display: 'block', width, maxWidth: 1, height: 'auto', flexShrink: 0 }}>
      <path d="M306 82c2-14-4-22-20-26l-43-7C224 33 203 21 171 20h-37C106 21 84 33 66 47L32 54c-14 3-20 12-20 25v7c0 5 3 8 8 8h280c4 0 6-3 6-7z" fill={BODY} />
      <path d="M12 76h294l0 11c0 4-2 7-6 7H20c-5 0-8-3-8-8z" fill={SHADE} />
      <path d="M229 49c-15-12-33-20-56-21h-11v21zM152 28h-17c-21 1-39 9-53 21h70z" fill={DARK} />
      <path d="M157 54v32M95 56c-3 9-3 17 0 26" stroke={SHADE} strokeWidth="2.5" fill="none" />
      <path d="M168 61h15M104 61h15" stroke={DARK} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M304 66c-9 0-17-2-21-8l8 1c7 1 11 3 13 7z" fill="#FFC94D" />
      <path d="M13 66c7 0 11-3 12-9l-5 2c-4 2-6 4-7 7z" fill="#D93A4A" />
      {[72, 246].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="92" r="22" fill={DARK} />
          <circle cx={cx} cy="92" r="11" fill={SHADE} />
          <circle cx={cx} cy="92" r="4" fill={DARK} />
        </g>
      ))}
    </Box>
  );
}
