import type { PaletteMode } from '@mui/material'

// Per-company meeting colors, the same palette the interview calendar page
// used (keys without the CSS variable's leading "--"). Every key has a light
// and a dark value. c1 and c3 are retired for new companies but stay resolvable.
export const MEETING_COLORS: Record<PaletteMode, Record<string, string>> = {
  light: {
    c0: '#ff0083', c1: '#0a7d5a', c2: '#3a5bd9', c3: '#b4570b', c4: '#7a3fc4', c5: '#0f7c99', c6: '#c2410c',
    c7: '#8a6d00', c8: '#2f7d32', c9: '#a3245b', c10: '#5b6b00', c11: '#4b5563', 'c-cato': '#167a4c',
    'c-solidus': '#b89400', c12: '#4338ca', c13: '#8b5a2b', c14: '#e11d48', c15: '#1e3a8a', c16: '#86198f',
    c17: '#ca8a04', 'c-buildots': '#e0650f',
    // c18: the theme's navy (the same in dark mode); c19: orange; c20: maroon; c21: mint; c22: plum; c23: muted gold.
    c18: '#2f4b7c', c19: '#d9480f', c20: '#7f1d1d', c21: '#0d9488', c22: '#c026d3', c23: '#8f7d24',
  },
  dark: {
    c0: '#ff5aa8', c1: '#3cc79a', c2: '#7d97ff', c3: '#f09a4a', c4: '#b38bf0', c5: '#4cc3e0', c6: '#ff8a5c',
    c7: '#e0bf3c', c8: '#6fcf73', c9: '#f07aab', c10: '#b5c93a', c11: '#a3acb9', 'c-cato': '#2f9a64',
    'c-solidus': '#e6c229', c12: '#8f93ff', c13: '#c8925c', c14: '#ff6b88', c15: '#7aa2ff', c16: '#e879f9',
    c17: '#f5c542', 'c-buildots': '#ff9443',
    c18: '#2f4b7c', c19: '#f76707', c20: '#b33a3a', c21: '#3dd6b5', c22: '#9d4edd', c23: '#8f7d24',
  },
}

/**
 * A meeting's color: the company's own palette color when company colors are
 * on and the meeting has a known key, otherwise the shared fallback (the
 * theme's primary color).
 */
export function meetingColor(colorKey: string | null, companyColors: boolean, mode: PaletteMode, fallback: string): string {
  if (!companyColors || colorKey === null) return fallback
  return MEETING_COLORS[mode][colorKey] ?? fallback
}
