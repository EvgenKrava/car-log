// Only Tools design tokens (direction B "Конструктор"), CarLog's accent is the car orange.
// Mirrors only-tools-core/packages/ui/only-tools.css: change colours there first, then here,
// so every Only Tools app keeps one style. MUI needs literal colours (it derives hover and
// alpha shades from them), which is why they are copied rather than read from CSS variables.
export const tokens = {
  color: {
    accent: '#FF7A45',
    accentHover: '#F0692F',
    // Text and icons on the orange. White is only 2.7:1 there, the dark plum is 6:1.
    onAccent: '#2A1420',
    onAccentMuted: '#4A2018',
    light: {
      bg: '#FFF8F1',                      // --ot-bg: warm paper
      surface: '#FFFFFF',                 // --ot-surface
      border: '#F1E7DB',                  // --ot-line
      fill: '#F8ECDF',                    // --ot-surface-2 (search fields, segmented tracks)
      textPrimary: '#2A2140',             // --ot-ink: plum ink
      textSecondary: '#6B6384',           // --ot-mut
      textTertiary: 'rgba(107, 99, 132, 0.6)',
      glass: 'rgba(255, 253, 250, 0.92)', // --ot-bar
      bar: '#FFFDFA',                     // tab bar and sidebar
      tint: '#FF7A45',                    // --ot-car
      accentText: '#C2480F',              // the orange dark enough to read as text on paper
      soft: '#FFE6DA',                    // selected tab, quiet bars, icon tiles
      success: '#147A52',
      error: '#C42B3C',
      warning: '#A35F00',
      progress: '#F0A020',                // "nearly there" bars
    },
    dark: {
      bg: '#17141F',
      surface: '#241F31',
      border: '#362F46',
      fill: '#2D2740',
      textPrimary: '#F3EEFA',
      textSecondary: '#ABA2C0',
      textTertiary: 'rgba(171, 162, 192, 0.6)',
      glass: 'rgba(29, 25, 39, 0.92)',
      bar: '#1D1927',
      tint: '#FF8A5C',
      accentText: '#FF8A5C',
      soft: '#43291F',
      success: '#2FD08F',
      error: '#FF7A88',
      warning: '#FFB547',
      progress: '#F0A020',
    },
    success: '#1A9A68',
    error: '#D93A4A',
    warning: '#C77700',
  },
  // sm: inputs/menus · md: dialogs · lg: cards and grouped lists (inset grouped cells) · sheet: phone bottom sheets
  radius: { sm: 14, md: 24, lg: 22, sheet: 24 },
  shadow: {
    sm: '0 4px 14px -10px rgba(42, 33, 64, 0.3)',
    md: '0 8px 24px -16px rgba(42, 33, 64, 0.35)',
  },
  // Motion: quiet confidence — things arrive decelerating, leave accelerating.
  // Animate only transform/opacity; user-initiated appearance only (never refetches).
  motion: {
    duration: { fast: 150, base: 220, slow: 320 }, // ms
    easing: {
      standard: 'cubic-bezier(0.2, 0, 0, 1)', // decelerate — arriving
      exit: 'cubic-bezier(0.4, 0, 1, 1)',     // accelerate — leaving
    },
  },
  // Nunito everywhere (self-hosted via @fontsource/nunito), rounded system fonts as the fallback.
  font: {
    family: "'Nunito', ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, 'Segoe UI', sans-serif",
    rounded: "'Nunito', ui-rounded, 'SF Pro Rounded', system-ui, -apple-system, sans-serif",
  },
} as const;
