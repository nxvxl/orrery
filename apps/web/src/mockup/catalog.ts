import type { AccountType, AssetClassKey, CategoryKind, Role } from './types'

export type DataTone = {
  /** Text and icon colour on paper and tinted wells. */
  ink: string
  /** Quiet tinted ground for squared glyph tiles and data pills. */
  tint: string
}

export type ChartTone = DataTone & {
  /** Chart fill that holds 3:1 against its tinted track or white paper. */
  fill: string
}

export const INCOME_TONE: ChartTone = {
  ink: '#1C6B4A',
  fill: '#278A60',
  tint: '#E6F4EC',
}

export const EXPENSE_TONE: ChartTone = {
  ink: '#A33A2C',
  fill: '#CC4F3A',
  tint: '#FBEAE6',
}

export const TRANSFER_TONE: ChartTone = {
  ink: '#285B8E',
  fill: '#3F78B8',
  tint: '#E8F1FA',
}

export const ACCOUNT_TYPES: Array<{
  value: AccountType
  label: string
  hint: string
}> = [
  { value: 'bank', label: 'Bank', hint: 'Checking, savings, or a joint account' },
  { value: 'ewallet', label: 'E-wallet', hint: 'Mobile wallet or payment app' },
  { value: 'cash', label: 'Cash', hint: 'Notes and coins on hand' },
  { value: 'credit', label: 'Credit card', hint: 'Balances can be negative' },
  { value: 'other', label: 'Other', hint: 'Anything that holds money' },
]

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'Bank account',
  ewallet: 'E-wallet',
  cash: 'Cash',
  credit: 'Credit card',
  other: 'Other account',
}

/** One ink family per account type; `fills` alternate when a type repeats in a chart. */
export const ACCOUNT_TYPE_TONES: Record<AccountType, DataTone & { fills: string[] }> = {
  bank: { ink: '#255C8A', tint: '#E6F0F8', fills: ['#4079BC', '#2F8BA0'] },
  ewallet: { ink: '#6346A0', tint: '#EFEBFA', fills: ['#7A58B8', '#A05BC0'] },
  cash: { ink: '#276A4A', tint: '#E4F3EA', fills: ['#288C6E', '#4C9A3F'] },
  credit: { ink: '#A43A32', tint: '#FAE8E6', fills: ['#CC536C', '#C45A3F'] },
  other: { ink: '#575763', tint: '#EFEFF4', fills: ['#B27A13', '#8C867B'] },
}

export const ASSET_CLASSES: Array<{
  value: AssetClassKey
  label: string
  ink: string
  fill: string
  tint: string
  hint: string
}> = [
  {
    value: 'gold',
    label: 'Gold',
    ink: '#8A5A0B',
    fill: '#A8730E',
    tint: '#FCF1D6',
    hint: 'Bars, coins, jewellery',
  },
  {
    value: 'silver',
    label: 'Silver',
    ink: '#4A6073',
    fill: '#6F8799',
    tint: '#EEF3F7',
    hint: 'Coins, bars',
  },
  {
    value: 'stocks',
    label: 'Stocks',
    ink: '#285B9A',
    fill: '#4678BD',
    tint: '#E8F0FB',
    hint: 'Shares and funds',
  },
  {
    value: 'bonds',
    label: 'Bonds',
    ink: '#65439A',
    fill: '#8060B8',
    tint: '#F1ECFA',
    hint: 'Government or corporate',
  },
  {
    value: 'property',
    label: 'Property',
    ink: '#8B482D',
    fill: '#B06143',
    tint: '#F9ECE5',
    hint: 'Land and buildings',
  },
  {
    value: 'vehicle',
    label: 'Vehicle',
    ink: '#1B665B',
    fill: '#2A8A79',
    tint: '#E3F3EF',
    hint: 'Cars, bikes, boats',
  },
  {
    value: 'other',
    label: 'Other',
    ink: '#5A564F',
    fill: '#8C867B',
    tint: '#F2F0EC',
    hint: 'Anything else you bought',
  },
]

export const ASSET_CLASS_MAP = Object.fromEntries(
  ASSET_CLASSES.map((item) => [item.value, item]),
) as Record<AssetClassKey, (typeof ASSET_CLASSES)[number]>

export const CATEGORY_ICON_OPTIONS: Array<{
  value: string
  label: string
  kind: CategoryKind | 'both'
}> = [
  { value: 'tag', label: 'Tag', kind: 'both' },
  { value: 'wallet', label: 'Wallet', kind: 'both' },
  { value: 'briefcase', label: 'Briefcase', kind: 'both' },
  { value: 'gift', label: 'Gift', kind: 'both' },
  { value: 'home', label: 'Home', kind: 'both' },
  { value: 'basket', label: 'Basket', kind: 'both' },
  { value: 'utensils', label: 'Dining', kind: 'both' },
  { value: 'train', label: 'Transit', kind: 'both' },
  { value: 'bag', label: 'Shopping', kind: 'both' },
  { value: 'heart', label: 'Health', kind: 'both' },
  { value: 'bolt', label: 'Utilities', kind: 'both' },
  { value: 'tv', label: 'Media', kind: 'both' },
  { value: 'plane', label: 'Travel', kind: 'both' },
  { value: 'book', label: 'Education', kind: 'both' },
  { value: 'laptop', label: 'Work', kind: 'both' },
  { value: 'backpack', label: 'School', kind: 'both' },
  { value: 'hand-coins', label: 'Contribution', kind: 'both' },
  { value: 'palette', label: 'Hobby', kind: 'both' },
]

/**
 * Category icons borrow a topic ink so a ledger row can be recognised at a glance.
 * Topics, not income/expense kind, choose the hue; the sign and arrow still carry direction.
 */
export const CATEGORY_TOPIC_TONES: Record<string, DataTone> = {
  tag: { ink: '#5E5951', tint: '#F1EFEB' },
  wallet: { ink: '#236B50', tint: '#E4F3EC' },
  briefcase: { ink: '#34528E', tint: '#E9EEFA' },
  laptop: { ink: '#34528E', tint: '#E9EEFA' },
  gift: { ink: '#8B3F6B', tint: '#F8EAF2' },
  'hand-coins': { ink: '#8B3F6B', tint: '#F8EAF2' },
  home: { ink: '#8B482D', tint: '#F9ECE5' },
  basket: { ink: '#9B4A1B', tint: '#FBECE2' },
  utensils: { ink: '#9B4A1B', tint: '#FBECE2' },
  train: { ink: '#2B5F8C', tint: '#E7F1F9' },
  bag: { ink: '#983760', tint: '#FAE9F0' },
  heart: { ink: '#AD3A4C', tint: '#FCEAEC' },
  bolt: { ink: '#866008', tint: '#FAF0D4' },
  tv: { ink: '#5D44A0', tint: '#F0EBFA' },
  plane: { ink: '#1D6A78', tint: '#E2F4F6' },
  book: { ink: '#236857', tint: '#E2F3ED' },
  backpack: { ink: '#236857', tint: '#E2F3ED' },
  palette: { ink: '#8A3F8F', tint: '#F5EAFA' },
}

export const DEFAULT_CATEGORY_TOPIC_TONE: DataTone = CATEGORY_TOPIC_TONES.tag

export function categoryTone(icon: string | undefined): DataTone {
  return (icon && CATEGORY_TOPIC_TONES[icon]) || DEFAULT_CATEGORY_TOPIC_TONE
}

export const ROLES: Array<{ value: Exclude<Role, 'owner'>; label: string; hint: string }> = [
  { value: 'editor', label: 'Editor', hint: 'Can add and change records' },
  { value: 'viewer', label: 'Viewer', hint: 'Can look, cannot change anything' },
]

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  editor: 'Editor',
  viewer: 'Viewer',
}
