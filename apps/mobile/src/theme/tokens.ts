export const colors = {
  canvas: '#ebebe9',
  surface: '#ffffff',
  surfaceSoft: '#f5f5f4',
  surfaceMuted: '#e5e5e3',
  ink: '#101010',
  inkSoft: '#3d3d3b',
  inkFaint: '#5b5b58',
  line: '#d6d6d3',
  lineStrong: '#7c7c78',

  carbon950: '#0a0a0a',
  carbon900: '#171717',
  carbon800: '#262626',
  carbon700: '#404040',
  carbon600: '#525252',

  signal: '#ffffff',

  income: '#1c6b4a',
  incomeFill: '#278a60',
  incomeSoft: '#e6f4ec',
  incomeBright: '#74d9ae',

  expense: '#a33a2c',
  expenseFill: '#cc4f3a',
  expenseSoft: '#fbeae6',
  expenseBright: '#ff9f88',

  transfer: '#285b8e',
  transferFill: '#3f78b8',
  transferSoft: '#e8f1fa',
  transferBright: '#90c6f5',

  accountsBright: '#9ac7f4',
  assetsBright: '#f4c95d',

  danger50: '#f3f3f1',
  danger100: '#e4e4e1',
  danger600: '#1a1a1a',
  danger700: '#0c0c0c',

  white: '#ffffff',
  black: '#000000',
  scrim: 'rgba(0, 0, 0, 0.58)',
  onDarkLine: 'rgba(255, 255, 255, 0.12)',
  onDarkMuted: 'rgba(255, 255, 255, 0.6)',
  onDarkFaint: 'rgba(255, 255, 255, 0.4)',
} as const

export const fonts = {
  sans: 'HankenGrotesk_400Regular',
  sansMedium: 'HankenGrotesk_500Medium',
  sansSemiBold: 'HankenGrotesk_600SemiBold',
  sansBold: 'HankenGrotesk_700Bold',
  figure: 'Spectral_400Regular',
  figureMedium: 'Spectral_500Medium',
  figureSemiBold: 'Spectral_600SemiBold',
} as const

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

export const radius = {
  panel: 8,
  control: 6,
  chip: 4,
  bar: 2,
} as const

export const assetClassTones: Record<
  string,
  { label: string; fill: string; ink: string; tint: string }
> = {
  gold: { label: 'Gold', fill: '#a8730e', ink: '#8a5a0b', tint: '#fcf1d6' },
  silver: { label: 'Silver', fill: '#6f8799', ink: '#4a6073', tint: '#eef3f7' },
  stocks: { label: 'Stocks', fill: '#4678bd', ink: '#285b9a', tint: '#e8f0fb' },
  bonds: { label: 'Bonds', fill: '#8060b8', ink: '#65439a', tint: '#f1ecfa' },
  property: { label: 'Property', fill: '#b06143', ink: '#8b482d', tint: '#f9ece5' },
  vehicle: { label: 'Vehicle', fill: '#2a8a79', ink: '#1b665b', tint: '#e3f3ef' },
  other: { label: 'Other', fill: '#8c867b', ink: '#5a564f', tint: '#f2f0ec' },
}

export const accountTypeTones: Record<string, { label: string; ink: string; tint: string }> = {
  bank: { label: 'Bank account', ink: '#255c8a', tint: '#e6f0f8' },
  ewallet: { label: 'E-wallet', ink: '#6346a0', tint: '#efebfa' },
  cash: { label: 'Cash', ink: '#276a4a', tint: '#e4f3ea' },
  credit_card: { label: 'Credit card', ink: '#a43a32', tint: '#fae8e6' },
  other: { label: 'Other account', ink: '#575763', tint: '#efeff4' },
}
