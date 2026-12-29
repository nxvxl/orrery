---
name: Orrery
description: Instrument-grade private ledger in black ink on white ruled paper, with color reserved for data.
colors:
  ink: "#101010"
  ink-soft: "#3d3d3b"
  ink-faint: "#5b5b58"
  paper-canvas: "#ebebe9"
  paper-surface: "#ffffff"
  paper-soft: "#f5f5f4"
  paper-muted: "#e5e5e3"
  line: "#d6d6d3"
  line-strong: "#7c7c78"
  signal: "#ffffff"
  income: "#1c6b4a"
  income-fill: "#278a60"
  income-soft: "#e6f4ec"
  income-bright: "#74d9ae"
  expense: "#a33a2c"
  expense-fill: "#cc4f3a"
  expense-soft: "#fbeae6"
  expense-bright: "#ff9f88"
  transfer: "#285b8e"
  transfer-fill: "#3f78b8"
  transfer-soft: "#e8f1fa"
  transfer-bright: "#90c6f5"
  accounts-bright: "#9ac7f4"
  assets-bright: "#f4c95d"
  danger-50: "#f3f3f1"
  danger-100: "#e4e4e1"
  danger-600: "#1a1a1a"
  danger-700: "#0c0c0c"
typography:
  display:
    fontFamily: "Hanken Grotesk, Avenir Next, Segoe UI, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.045em"
  figure:
    fontFamily: "Spectral, Georgia, serif"
    fontSize: "3.4rem"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Hanken Grotesk, Avenir Next, Segoe UI, system-ui, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Hanken Grotesk, Avenir Next, Segoe UI, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Hanken Grotesk, Avenir Next, Segoe UI, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.075em"
rounded:
  panel: "8px"
  control: "6px"
  tile: "6px"
  chip: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "#171717"
    textColor: "{colors.signal}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "#262626"
  button-accent:
    backgroundColor: "{colors.signal}"
    textColor: "#0a0a0a"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  button-accent-hover:
    backgroundColor: "{colors.paper-muted}"
  button-secondary:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "40px"
  field-input:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
    height: "42px"
  panel:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "20px"
  panel-dark:
    backgroundColor: "#171717"
    textColor: "{colors.signal}"
    rounded: "{rounded.panel}"
    padding: "24px"
  nav-active:
    backgroundColor: "{colors.signal}"
    textColor: "#0a0a0a"
    rounded: "{rounded.control}"
    padding: "6px 10px"
    height: "36px"
---

# Design System: Orrery

## Overview
**Creative North Star: "The Private Ledger."**

Orrery — named for the mechanical model of the solar system — is a manual-first financial ledger with the density and confidence of a printed bank book and the legibility of an instrument panel. Its chrome is pure black and white: black ink on crisp ruled ledger paper and deep carbon-black fields for navigation, menus, dialogs, and statements. Its data speaks in a small set of purposeful ledger inks — green for income, red for expenses, blue for transfers, and distinct families for account types, asset classes, and category topics. Money is set in Spectral, the way figures are set in a printed statement; everything that asks the user to read, choose, or act is set in tight, bold Hanken Grotesk.

The system extends semantic tokens in `apps/web/src/styles/index.css`, the data palette in `apps/web/src/mockup/catalog.ts`, and the Orrery mark (`BrandMarkArt`): a carbon tile carrying a white central sun, two tilted orbit tracks, and two orbiting bodies. The organizing law is **ink for chrome, hue for data**: sidebar, mobile chrome, space switchers, sheets, dialogs, forms, and buttons never take a hue, while amounts, glyph tiles, chart fills, legend markers, and data markers always use a token from the ledger palette. Meaning is carried by color plus sign, label, icon, and position. It refuses cream-and-serif editorial templates, glass cards, pastel glows, large corner radii, pill-shaped buttons, neon-on-black, and rainbow chrome. Depth comes from layered paper construction: a 1px ink border, an inset top highlight, a 1px cut edge, and a soft offset ambient shadow, with dark panels carrying a faint 24px ledger ruling.

**Key Characteristics:**
- Neutral paper ground with a 32px ledger ruling; crisp white paper panels and deep carbon-black fields.
- One hard signal — pure white on carbon fields, pure black ink on paper — for the primary action and the current location, never for data.
- Ink for chrome, hue for data: navigation, menus, dialogs, and controls stay achromatic; data uses semantic ledger inks across glyphs, numbers, bars, legends, and dials.
- Income green, expense red, transfer blue; account types, asset classes, and category topics each have their own ink family, always paired with a label, icon, sign, or position.
- Hanken Grotesk 700 with tight negative tracking for every heading; Spectral 600 reserved for money figures and the auth statement headline.
- Short corners — 8px panels, 6px controls and glyph tiles, 4px status chips, 2px bars. No pill buttons.
- Tactile raised controls with a 2px dark key-edge; a proportional orrery dial in net worth; a gold-ink stamped "at cost" seal on asset totals.
- Spaces carry no configurable color: every space uses the same ink initials tile and the same signal treatment, regardless of data colors on the page.

## Colors
Two layers share the page: an achromatic chrome and a semantic ledger-ink palette. Carbon and paper carry all navigation, menus, dialogs, forms, and actions. Hue appears only where data is reported — amounts, glyphs, chart fills, legend markers, and category labels. Every colored signal also carries a sign, label, icon, or position, so color never carries meaning alone. All data text inks are at least 4.5:1 on white paper and on their own tint; chart fills are at least 3:1 against their tinted track or white paper.

### Primary
- **Carbon / Black fields** (Tailwind `neutral-950` `#0a0a0a`, `neutral-900` `#171717`, `neutral-800` `#262626`, `neutral-700` `#404040`, `neutral-600` `#525252`): Sidebar (`bg-neutral-950`), mobile header and bottom bar, space switcher, More sheet, statement panels, primary buttons, and dialog headers. Pure white `#ffffff` is the text on these fields. The chrome ramp comes from Tailwind's built-in `neutral` scale, used directly as utilities rather than mirrored as CSS custom properties in `index.css`; the ink, paper, and data tokens live in `index.css` and `apps/web/src/mockup/catalog.ts`.
- **Signal** (`#ffffff` on carbon, `#101010` ink on paper): Solid Add transaction block in the sidebar, active navigation block and mobile tab, and active selection in segmented controls. The signal is reserved for actions and current location; it never encodes data and never becomes a chart color.

### Secondary — data inks
- **Income / credit** (`#1c6b4a` text, `#278a60` fill, `#e6f4ec` soft): positive amounts, income bars, income legend dots, and the income-column marker. On carbon panels use `#74d9ae`.
- **Expense / debit** (`#a33a2c` text, `#cc4f3a` fill, `#fbeae6` soft): expense amounts, spending bars, negative net figures, and debt markers. On carbon panels use `#ff9f88`. Destructive actions themselves stay solid ink blocks and quiet gray wells, not red.
- **Transfer / internal** (`#285b8e` text, `#3f78b8` fill, `#e8f1fa` soft): transfers, Internal movement chips and arrows, transfer legend dots, and explanatory bullets. On carbon panels use `#90c6f5`.
- **Net-worth dial** (`#9ac7f4` accounts, `#f4c95d` assets at cost): the two arcs, their legend squares, the two component figures on the carbon panel, and the centered asset percentage all repeat the same pairing. The track is white at 10% and the dotted outer ring white at 26%.
- **Account-type inks**: Bank `#255c8a` on `#e6f0f8`; E-wallet `#6346a0` on `#efebfa`; Cash `#276a4a` on `#e4f3ea`; Credit card `#a43a32` on `#fae8e6`; Other `#575763` on `#efeff4`. Each type also carries its icon. In the account-share bar, repeated types alternate fills within the same ink family (`#4079bc`/`#2f8ba0` for banks, and so on), while the legend repeats the segment colors.
- **Asset-class inks**: Gold `#8a5a0b` on `#fcf1d6`, fill `#a8730e`; Silver `#4a6073` on `#eef3f7`, fill `#6f8799`; Stocks `#285b9a` on `#e8f0fb`, fill `#4678bd`; Bonds `#65439a` on `#f1ecfa`, fill `#8060b8`; Property `#8b482d` on `#f9ece5`, fill `#b06143`; Vehicle `#1b665b` on `#e3f3ef`, fill `#2a8a79`; Other `#5a564f` on `#f2f0ec`, fill `#8c867b`. Inks color glyphs and class labels; fills color allocation bars and legend squares; every bar and legend is also labelled by name and percentage.
- **Category topic inks**: category glyph tiles take their hue from the topic icon, not income/expense kind; the amount sign and arrow still carry direction. Home `#8b482d` on `#f9ece5`; Food (basket, utensils) `#9b4a1b` on `#fbece2`; Transit (train) `#2b5f8c` on `#e7f1f9`; Travel (plane) `#1d6a78` on `#e2f4f6`; Shopping (bag) `#983760` on `#fae9f0`; Health (heart) `#ad3a4c` on `#fceaec`; Utilities (bolt) `#866008` on `#faf0d4`; Subscriptions (tv) `#5d44a0` on `#f0ebfa`; Education/School (book, backpack) `#236857` on `#e2f3ed`; Work (briefcase, laptop) `#34528e` on `#e9eefa`; Gifts/Contributions (gift, hand-coins) `#8b3f6b` on `#f8eaf2`; Hobby (palette) `#8a3f8f` on `#f5eafa`; Interest (wallet) `#236b50` on `#e4f3ec`; Other (tag) `#5e5951` on `#f1efeb`. Archived categories drop their glyph to grayscale and keep the Archived chip.
- **Space marks**: One fixed ink tile (`neutral-900` with white initials) on paper, and a white tile with ink initials on dark chrome. Spaces have no configurable color; initials come from the space name and nothing in the UI offers a color choice.

### Neutral
- **Paper** (`#ebebe9` canvas, `#ffffff` surface, `#f5f5f4` soft, `#e5e5e3` muted): Page ground, panels, recessed wells, hover fills, and selection fills.
- **Ink** (`#101010`, `#3d3d3b`, `#5b5b58`): Primary, secondary, and meta text. `ink-faint` is the lightest text on paper and stays above 4.5:1 on the canvas and paper surfaces.
- **Line** (`#d6d6d3`, `#7c7c78`): Panel borders, dividers, input borders, and bar tracks.
- **Danger** (`#f3f3f1`, `#e4e4e1`, `#1a1a1a`, `#0c0c0c`): Monochrome destructive wells, borders, and solid ink confirm buttons.

### Named Rules
**The One Signal Rule.** The signal (pure white on carbon, pure black ink on paper) marks the primary action and the current location — nowhere else. It is a flat fill, never a gradient or a glow, and never a data color. If three unrelated things in one viewport are signal-filled, two are wrong.

**The Chrome-Is-Ink Rule.** Sidebar, mobile header and tab bar, space switcher, More sheet, dialogs, menus, buttons, fields, focus rings, and destructive confirm surfaces are strictly black, white, and neutral gray. No hue touches navigation, chrome, or a control's base state.

**The Data-Wears-Ink Rule.** Hue appears only in reported data: amounts, glyph tiles, chart fills, legend markers, data pills, and category labels. Every data color is paired with a label, sign, icon, or position, and every paper ink holds at least 4.5:1 on white and on its own tint; every chart fill holds at least 3:1 against its track. If a hue appears on chrome or decoration, it is wrong.

**The Cost-Basis Rule.** Asset amounts are always labelled "at purchase cost", "purchase price", or "at cost". Never "market value", "current worth", or gain/loss. The dashed-rotation `ledger-stamp` seals that rule on totals in gold ink.

## Typography
**Display / UI Font:** Hanken Grotesk variable (self-hosted 400–700, fallback Avenir Next / system-ui). **Figure Font:** Spectral (self-hosted 400/500/600, fallback Georgia). No other families ship.

Hanken Grotesk carries every heading and control. Tight negative tracking and 700 weight give page titles and panel headings a compact, authoritative voice. Spectral is reserved for money figures — net worth, month net, savings rate, totals, prices, and large amount inputs — where its tabular figures and editorial contrast do real work.

### Hierarchy
- **Figure** (Spectral 600, 3.4rem desktop / 2.3–2.8rem mobile, 0.95 line-height, −0.035em; 1.55–2rem inside panels and rows): Net worth, month figures, asset totals, and amount inputs. Always breaks cleanly at 320px.
- **Page title / Display** (Hanken Grotesk 700, 1.75rem mobile → 2rem desktop, 1.02 line-height, −0.045em): One `h1` per page, sentence case, short ("Overview", "Transactions", "Account settings").
- **Panel heading / Headline** (Hanken Grotesk 700, 1.05–1.1rem, 1.25 line-height, −0.025em): Section titles inside panels, paired at most with one short 11px subline.
- **Body** (Hanken Grotesk 400, 0.75–0.8125rem, 1.25–1.4 line-height): Descriptions and supporting sentences, kept to one line where possible.
- **Label** (Hanken Grotesk 700, 0.6875rem, uppercase, 0.075em tracking): Field labels, buttons, and status pills. Section micro-labels and table headers may step down to 0.625rem uppercase with 0.12–0.16em tracking.
- **Meta** (Hanken Grotesk 400–600, 0.6875rem, 1rem line-height): Dates, row subtitles, hints, and inline notes. 11px is the practical body-meta floor; 9–10px is reserved for uppercase tracked micro-labels and non-essential marks inside dark diagrams.

## Layout
Desktop uses a fixed 15.5rem carbon-black sidebar (`sticky`, `100dvh`) beside a fluid main column capped at 86rem. Main padding is 16px mobile, 24px at `lg`, and 32–40px at `xl`. Overview splits 7/5 on the 12-column grid at `xl`; list-plus-summary pages split 8/4. Grid gaps are 16px everywhere. Panels use 16–20px padding, 24px on statement panels. Page headers are a single compact row: short title, one-line context string, and one action button, with 20–24px below.

Below `lg` (1024px), the sidebar gives way to a carbon-black sticky header (flat mark, light space-switch chip, white avatar tile) and a carbon-black five-tab bottom bar whose active icon block is the white signal with ink text, with safe-area bottom padding and 7rem bottom padding on the main column so the bar never covers the last row.

At 320px every page, sheet, and dialog fits without horizontal scrolling. Cards stack in one column, row action buttons wrap beneath their records, filter grids pair two controls per row, and long money figures wrap or scale rather than clip.

## Elevation & Depth
Depth is material rather than decorative. Paper panels sit on the ledger canvas with a crisp 1px line border, an inset white top highlight, a 1px cut edge, and a soft offset ambient shadow. Dark panels are fields, not cards with glows: a 1px carbon-black border, a faint 24px horizontal ledger ruling, and inset highlights on controls inside them.

- **Panel shadow** (`inset 0 1px 0 rgb(255 255 255 / 0.9), 0 1px 0 rgb(10 10 10 / 0.08), 0 18px 34px -28px rgb(0 0 0 / 0.55)`): Every paper panel resting on the canvas.
- **Float shadow** (`inset 0 1px 0 rgb(255 255 255 / 0.75), 0 2px 0 rgb(0 0 0 / 0.12), 0 28px 52px -24px rgb(0 0 0 / 0.5)`): Dialogs, sheets, popovers, toasts.
- **Key-edge buttons** (`inset 0 1px 0 rgb(255 255 255 / 0.16), 0 2px 0 #000000, 0 10px 16px -10px rgb(0 0 0 / 0.55)`): Primary buttons and active nav blocks look pressed from solid stock; on `:active` they translate down 2px and the edge collapses. White accent blocks on carbon use a mid-gray `#8a8a8a` key-edge.
- **Atmosphere**: the page ground carries a 32px horizontal ledger ruling at roughly 5.5% ink, fixed; there is no two-axis grid. Dark panels carry a faint 24px horizontal ruling that fades toward the bottom. There are no radial washes, spotlight glows, gradient planets, or gradient text.

## Shapes
Panels use 8px corners (`rounded-panel`); inputs, selects, buttons, icon buttons, navigation items, glyph tiles, avatars, and space marks use 6px corners (`rounded-control`). Status chips use 4px corners. Progress bars and allocation segments use 2px corners and hairline gaps. Circular forms are reserved for true indicators inside diagrams and dots, never for buttons. Borders are 1px on all sides; never a single coloured bar down one side. Rows are separated by full-width hairlines. The "At cost" seal and the auth diagram callouts are the only deliberately rotated elements.

## Components
**Buttons.** 6px corners with min-height 36px compact, 40px default, 44px large; every button grows to 44px below `lg` for touch. Font weight 700, 12–14px. Primary is carbon `neutral-900` with white text and a 2px `#000000` key-edge; accent is the white signal block with ink text and a 2px `#8a8a8a` key-edge, used only on dark chrome for the sidebar Add transaction block; secondary is paper with a 1px strong-line border and a 1px bottom edge; ghost is text-only; danger is solid ink `danger-600` with white text; danger-soft is a quiet gray well with `danger-100` border and ink text. Hover deepens the fill; active presses down 2px; disabled drops to 50% and loses its edge. Every button shows a 2px ink focus ring (white on dark).

**Field inputs and selects.** 42px tall on desktop and 44px on phones, paper surface, 1px `#7c7c78` border, 6px corners, inset top shadow. Labels are 11px uppercase Hanken 700 in `ink-soft` with 0.075em tracking. Focus moves to ink with a 3px 14% ink ring; errors switch to a heavy ink border and dot-prefixed message beneath. Placeholders use `ink-faint` (above 5:1). Selects are native with a custom chevron. Amount fields use Spectral 600 with a bordered currency-code chip.

**Panels and ledger rows.** Paper panel, 8px corners, 1px line border and layered paper shadow. Headers are compact: 1.05–1.1rem Hanken 700 with an optional 11px subline and a right-aligned 12px bold link or icon button pair. Rows pair a 32px squared ink-tinted glyph tile (category topic, account type, or asset class) with a 13px bold title, 11px meta, and right-aligned 13px tabular amount with an 11px date or type note. Income amounts read in green `text-income`, expense amounts in red `text-expense`, transfers in blue `text-transfer`; signs (+/−) and the type note repeat the meaning. Rows are 52–57px tall on the dashboard and transactions ledger, 44–48px in dense category lists, hover to `surface-soft`. Summary bars, allocation bars, dial arcs, and legend markers use the same data inks and fills; tracks are the pale `-soft` tints.

**Navigation.** The carbon sidebar is strictly monochrome: flat orrery mark and "PRIVATE LEDGER" wordmark, a bordered space-switcher block, the solid white Add transaction button (ink text, `#8a8a8a` key-edge), Track and Manage groups under 10px ruled uppercase labels, and a compact bordered account block with a privacy note. The active link is a full white-signal block with ink text, a matching 2px key-edge, and a tiny "ON" tag. The mobile bottom bar repeats the carbon field with a 40×28px white active icon block and white active label. Active rows in the space switcher and More sheet use a soft `neutral-100` fill and an ink check. No data hue enters the sidebar, header, tab bar, or More sheet, and the treatment never changes per space.

**Space switcher.** Popover of 8px-cornered paper listing spaces with ink initials tiles, currency, role, member count, a soft `neutral-100` active-row tint with an ink check; a dashed "Create a new space" row closes it. On desktop it fits inside the 13.75rem sidebar column so it never triggers horizontal scroll; on phones it anchors to the right edge below the header and fits 320px. It has no colored marks or accents.

**Dialogs and sheets.** Native `<dialog>` elements with a 3px-blurred black backdrop. Center dialogs are 30rem (38rem wide variant), capped at `100dvh - 2rem`; the mobile More menu is the only entry sheet and slides in from the right at 30rem. Every dialog opens with a deep carbon header carrying a 1.35rem Hanken 700 title, 12px white-70 description, and a bordered close button. The body scrolls independently on paper; footers sit on `surface-soft` with stacked full-width buttons on phones and right-aligned buttons from `sm`. Dialog chrome, fields, and footer actions stay achromatic; only data-bearing glyphs and pickers inside the body carry ink color. The category icon picker previews each topic's tint and ink on its 40px buttons, with a dark border and double ring marking the selection.

**Transaction dialog.** Centered on every viewport like the other record dialogs. Segmented Expense / Income / Transfer control on a recessed well (active segment is solid ink with white text), a Spectral amount field with currency chip, then category, date, account labels that follow the type ("Paid from", "Received into", "From"/"To"), and an optional note. Editing shows a compact summary strip with the colored category glyph and delete, confirmed in a second named dialog.

**Status chips.** 4px corners, 11px uppercase 700 with 0.055em tracking. Chrome and role pills stay achromatic: neutral `surface-muted`/`ink-soft`, positive `neutral-100`/`neutral-900`, info white with a `neutral-300` inset ring, ink `neutral-900`/white for the "You" tag, on-dark white/10. Data chips use ledger ink: transfer movement uses `transfer-soft`/`transfer`, and the credit-card "Card" flag uses `expense-soft`/`expense`. Colored chips always keep their text label.

**Orrery dial and cost stamp.** The carbon net-worth panel pairs its white figure with a 160px dial: a dotted outer ring, a 14px white/10 track, an accounts arc in `#9ac7f4` and an assets-at-cost arc in `#f4c95d`, with the component amounts and legend squares repeating those two colors and the asset percentage centred in Spectral gold with "ASSETS AT COST" in 9px tracked uppercase. Asset totals carry the `ledger-stamp`: a 1.5px current-colour frame, 10px uppercase 700 tracking, rotated −2°, filled `#fcf1d6` with `#8a5a0b` gold ink on paper.

**Auth story.** Desktop splits a carbon-black schematic panel against the ruled paper form. The left panel holds a 3.75rem tight Hanken 700 headline with the final word in flat white, a short one-sentence promise, a technical orrery diagram (thin solid and dashed white rings, crosshair axes, a flat white net-worth disc with ink rings, and four plain-text callouts keyed by the data inks: income `#74d9ae`, expenses `#ff9f88`, accounts `#9ac7f4`, assets `#f4c95d`), and a single privacy line. On phones the story panel is hidden; the form starts below the flat mark with a compact segmented Sign in / Create account switch.

**Empty states.** Honest, never fake zeros. A new space shows a carbon field with a compact headline, one white signal action to add an account, and three numbered ledger steps divided by hairlines; the page header carries the transaction action so the hero stays uncluttered. Empty pages and lists keep the page header's primary action as the single add control and use an icon, a short headline, one concise explanation, and optional data-type glyph chips — no repeated add button inside the state. When an empty state previews data types (account types, asset classes), those glyph tiles keep their ink so the palette stays legible before records exist.

## Do's and Don'ts
### Do:
- **Do** keep all chrome and controls strictly black, white, and neutral grays: canvas `#ebebe9`, panels `#ffffff`, carbon fields `#0a0a0a` / `#171717`, ink `#101010`; let tonal contrast, typography, and the 1px/2px edge system carry chrome hierarchy.
- **Do** use pure white on carbon fields as the single signal for the primary action and current location, and keep the sidebar, mobile header, bottom bar, space switcher, More sheet, dialogs, and menus achromatic.
- **Do** reserve hue for data: income green, expense red, transfer blue, account-type inks on glyph tiles, asset-class inks on glyphs/labels/allocation bars, and category-topic inks on glyph tiles. Use the exact tokens in `catalog.ts` and `index.css`.
- **Do** pair every data color with a sign (+/−), label, icon, percentage, or position, and keep text contrast at 4.5:1 on white and tint and chart fills at 3:1 on their track. Icons are never the only cue.
- **Do** keep one fixed ink initials tile for every space and the same white signal navigation in every space; spaces have no color setting.
- **Do** label asset totals "at purchase cost" or "purchase price" and note that deleting a linked purchase credits the account without changing net worth. Stamp totals in gold ink.
- **Do** use Spectral only for money figures and amount inputs, Hanken Grotesk 700 for every heading/control, tabular numerals, locale-aware `Intl` formatting, and 11px as the practical meta floor.
- **Do** use the 8px/6px/4px radius ladder, inset-lit paper depth, key-edge buttons, squared glyph tiles, and the proportional orrery dial.
- **Do** keep destructive actions named, confirmed, and monochrome (solid ink blocks and gray wells) until hover; preserve 44px-oriented touch targets, visible focus, native dialogs, and the phone/desktop navigation split.

### Don't:
- **Don't** use serif headings, warm cream canvases, radial background washes, gradient fills, gradient text, glow shadows, glass cards, or neon-on-black.
- **Don't** put hue on chrome, navigation, menus, sheets, buttons, inputs, focus rings, or destructive confirm surfaces. No oxblood, gilt chrome, per-space colors, or rainbow navigation.
- **Don't** color code only by hue, invent colors outside the ledger palette, use color for decoration or emphasis without data meaning, or add a per-space color option, colored space marks, or space-driven accent classes.
- **Don't** use pill-shaped buttons, 16px+ card radii, oversized padding, or oversized decorative panels; density is part of the identity.
- **Don't** use the white signal as a large page field or for more than one unrelated primary signal per viewport.
- **Don't** show market values, live prices, gain/loss formatting, or unlabelled asset totals.
- **Don't** place an uppercase eyebrow above page titles, number sections decoratively, or stretch list panels into empty card bottoms.
- **Don't** pre-check consent, prompt for notifications, invent testimonials, metrics, pricing, or bank connections, or add more than one ambient animation (disabled under reduced motion).
