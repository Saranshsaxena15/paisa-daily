export const C = {
  bg: '#0B0A12',
  bg2: '#12101D',
  card: '#171527',
  card2: '#201D35',
  card3: '#2A2645',
  line: 'rgba(255,255,255,0.07)',
  line2: 'rgba(255,255,255,0.12)',
  text: '#F5F3FF',
  sub: '#B4AFCF',
  muted: '#7A7596',
  accent: '#A78BFA',
  accentSoft: 'rgba(167,139,250,0.16)',
  pink: '#F472B6',
  /** Status colors: only for saved / over budget, always shown with an icon and label. */
  good: '#4ADE80',
  goodSoft: 'rgba(74,222,128,0.14)',
  bad: '#FB7185',
  badSoft: 'rgba(251,113,133,0.14)',
  warn: '#FBBF24',
  warnSoft: 'rgba(251,191,36,0.14)',
  sky: '#7DD3FC',
} as const;

export const GRAD = {
  brand: ['#A78BFA', '#F472B6'] as const,
  brandDeep: ['#7C3AED', '#DB2777'] as const,
  good: ['#34D399', '#A3E635'] as const,
  bad: ['#FB7185', '#F97316'] as const,
  night: ['#1E1B3A', '#0B0A12'] as const,
  card: ['#221E3A', '#171527'] as const,
};

export const F = {
  r: 'PlusJakartaSans_400Regular',
  m: 'PlusJakartaSans_500Medium',
  s: 'PlusJakartaSans_600SemiBold',
  b: 'PlusJakartaSans_700Bold',
  x: 'PlusJakartaSans_800ExtraBold',
} as const;

export const R = { sm: 12, md: 18, lg: 24, xl: 32, pill: 999 } as const;
