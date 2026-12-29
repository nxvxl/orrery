---
version: 1
slug: "apps-web-src-mockup-pages-dashboard-page-tsx"
primary_target: "apps/web/src/mockup/pages/dashboard-page.tsx"
related_targets: []
---

# Surface brief — Orrery app mockup

- **Scope:** `/login`, `/register`, `/` overview, `/transactions`, `/accounts`, `/assets`, `/categories`, `/spaces`, `/account`.
- **Mode:** Operate.
- **Audience:** Individuals and household organizers who record money by hand and want clarity without shame or bank connections.
- **Job:** Make capture fast, prove space isolation and honest cost-basis numbers, and let every management flow be inspected without a backend.
- **Proof:** Synchronised synthetic data across three spaces, live derived balances and summaries, working add/edit/archive/delete/reassign flows, working space creation and member management, and explicit empty states for a new space.
- **Constraints:** English only; responsive from 320px; WCAG 2.2 AA focus and contrast; no fabricated commercial claims; assets always labelled at purchase cost; demo data stays in the browser and is marked synthetic.

## Direction contract

**THESIS:** An instrument-grade private ledger: black ink on white ruled ledger paper, deep carbon-black chrome, one hard black-and-white signal, and color reserved only for the numbers. Sidebar, mobile header, bottom bar, space menu, dialogs, and controls stay strictly monochrome; amounts, glyphs, allocation bars, legends, and the net-worth dial speak in a semantic ledger-ink palette so data reads at a glance without turning the workspace into a dashboard toy.

**OWN-WORLD:** Neutral ruled-paper ground and crisp white panels with 1px ink borders, 6–8px corners and inset-lit layered shadows; a carbon-black sidebar, mobile chrome, statement panels and dialog headers; solid white on carbon (black ink on paper) for the primary action and current location. Data carries the hue: income in green (`#1c6b4a` / `#278a60` on `#e6f4ec`), expenses in red (`#a33a2c` / `#cc4f3a` on `#fbeae6`), transfers in blue (`#285b8e` / `#3f78b8` on `#e8f1fa`), accounts in sky blue and assets at cost in gold on the carbon net-worth panel, each account type in its own icon-and-tint family, each asset class in its own ink and chart fill, and each category icon in a topic tint. Every color is paired with a label, sign, icon, or percentage. Spaces share one fixed ink initials tile with no configurable color. Tight bold Hanken Grotesk headings over Spectral money figures; squared ink-tinted glyph tiles, ruled ledger rows, compact uppercase micro-labels, a proportional blue-and-gold orrery dial for net-worth mix, and a gold-ink stamped "at cost" seal.

**STORY:** A visitor sees that Orrery separates life into spaces, keeps both feet on cost basis, and makes an entry take seconds. They sign in, read the month and net worth, then add, edit, filter, or manage records and spaces without hitting a dead end. Color marks what the money is doing, while every control that steers it stays black and white.

**FIRST VIEWPORT:** Desktop shows a compact 15.5rem carbon sidebar (flat orrery mark, space switch, solid white Add transaction block, ruled nav) beside a dense 7/5 overview: a carbon net-worth panel with a large white Spectral figure, blue accounts / gold assets figures, and a proportional two-color orrery mix dial on the left; a paper month-in-review panel with green income and red expense bars and stacked net saved / savings rate figures on the right; recent activity and assets-at-cost ledger panels sit directly below with ink-tinted glyph tiles, green/red/blue amounts, and a multi-color allocation bar. Mobile shows a carbon header with space chip and avatar, compact page title and action, single-column panels, and a five-tab carbon bottom bar with a white active block.

**FORM:** Established-world extension with no surface roll; seed: none (pinned) — "Orrery tokens in `apps/web/src/styles/index.css`, the data palette in `apps/web/src/mockup/catalog.ts`, and the Orrery mark (`BrandMarkArt`): carbon tile, white central sun, two tilted orbit tracks, two orbiting bodies, extended across the app rather than replaced."

**PALETTE REVISION:** Black-and-white chrome is now paired with semantic data inks instead of an all-achromatic page. The earlier oxblood-and-gilt passbook palette stays retired. Navigation, space menus, dialogs, buttons, fields, and destructive actions remain strictly monochrome; hue appears only on data (amounts, glyphs, charts, legends, data chips, category pickers, and cost-basis seal). Configurable per-space accent colors remain removed. Structure, type, density, and copy are unchanged.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
