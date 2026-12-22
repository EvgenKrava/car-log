import type { SvgIconComponent } from '@mui/icons-material';
import OpacityIcon from '@mui/icons-material/OpacityOutlined';
import TireRepairIcon from '@mui/icons-material/TireRepairOutlined';
import DiscIcon from '@mui/icons-material/AlbumOutlined';
import FactCheckIcon from '@mui/icons-material/FactCheckOutlined';
import BuildIcon from '@mui/icons-material/BuildOutlined';
import CategoryIcon from '@mui/icons-material/CategoryOutlined';
import type { EventCategory } from '@carlog/contracts';

// One Only Tools palette colour per category (see only-tools.css), dark enough to read as an
// icon on a light tint of itself (see categoryTint). Use categoryColor for the icon itself,
// it lightens the colour in dark mode.
export const CATEGORY_META: Record<EventCategory, { color: string; Icon: SvgIconComponent }> = {
  oil_change: { color: '#B86E00', Icon: OpacityIcon },   // oil is amber
  tires: { color: '#7B5CFF', Icon: TireRepairIcon },     // violet: road and rubber
  brakes: { color: '#D93A4A', Icon: DiscIcon },          // red: heat and stop
  inspection: { color: '#16875B', Icon: FactCheckIcon }, // green: checked
  repair: { color: '#DB5A24', Icon: BuildIcon },         // CarLog orange: mechanical work
  other: { color: '#71698A', Icon: CategoryIcon },       // muted plum
};

const channels = (color: string): [number, number, number] => {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// Low-opacity wash of a category colour for icon tiles, deeper in dark mode so the tint
// survives the darker surface.
export function categoryTint(color: string, mode: 'light' | 'dark'): string {
  return `rgba(${channels(color).join(', ')}, ${mode === 'dark' ? 0.22 : 0.13})`;
}

// The category colour as an icon or text: mixed with white in dark mode to keep its contrast.
export function categoryColor(color: string, mode: 'light' | 'dark'): string {
  if (mode === 'light') return color;
  return `rgb(${channels(color).map((c) => Math.round(c + (255 - c) * 0.4)).join(', ')})`;
}
