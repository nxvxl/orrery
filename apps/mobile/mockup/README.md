# Orrery Mobile — UI Mockup

A self-contained, interactive HTML mockup for the Orrery Expo client. It is a
design reference for the implementation plan in
[`docs/MOBILE_PLAN.md`](../../../docs/MOBILE_PLAN.md) and uses the existing
"Private Ledger" design system (`DESIGN.md`, `apps/web/src/styles/index.css`,
`apps/web/src/mockup/catalog.ts`).

## Open it

No build step or server is required. Open `index.html` directly in a browser:

```text
apps/mobile/mockup/index.html
```

Or serve it locally if you prefer:

```bash
cd apps/mobile/mockup
python3 -m http.server 4174
# http://localhost:4174
```

## Modes

- **All screens** — a gallery of every screen at 390 × 844 pt with a short
  design note. Phone content scrolls where the real screen would scroll.
- **Prototype** — a single phone with working navigation: bottom tabs, header
  quick-add, space chip → space switcher, activity rows → transaction detail,
  assets → purchase form, More → categories / space settings, and back
  buttons. Use the sidebar index, Previous/Next buttons, or tap inside the
  phone.

URL shortcuts are supported for review links:

```text
index.html?mode=prototype&screen=overview
index.html?mode=prototype&screen=addtransaction
```

## Screens

| # | Screen | Notes |
| --- | --- | --- |
| 01 | Sign in | Paper auth screen, Sign in / Create account switch, no email field |
| 02 | Onboarding | Default Personal space: currency + timezone, seeded categories note |
| 03 | Overview | Net worth + orrery dial, month summary, recent activity, assets at cost |
| 04 | Add transaction | Expense / Income / Transfer modal with type-aware account labels |
| 05 | Transactions | Cash-flow summary, search, filters, type chips, day groups |
| 06 | Transaction detail | Full record, balance impact note, edit/delete actions |
| 07 | Accounts | Account total, active accounts, Card flag, archived account |
| 08 | Assets | "At cost" stamp, allocation bar, purchase lots |
| 09 | Asset purchase | Class picker, purchase price, optional quantity/unit, funding account |
| 10 | Categories | Expense/Income switch, default/custom/archived chips, reassignment rule |
| 11 | Space switcher | Bottom sheet over Overview with currency, role, member count |
| 12 | Space settings | Settings, locked currency, members, pending invite, invite form |
| 13 | More | Profile, categories, space settings, inbox, session actions |
| 14 | Empty space | Honest carbon hero with one white signal action and three steps |
| 15 | Offline | Live data unavailable, no stale balances, single retry action |
| 16 | Viewer access | Read-only banner, quick-add removed, role-aware overview |

## Design decisions shown

- **Ink for chrome, hue for data.** Header, tab bar, buttons, fields, and
  sheets are achromatic; colour appears only in amounts, glyph tiles, charts,
  legends, and the net-worth dial.
- **Header quick-add.** A 36pt white `+` in the carbon header is the primary
  transaction action, so capture is one tap from every tab. It is hidden for
  viewers and on an empty space (where the hero owns the single signal).
- **Five tabs + More.** Overview, Activity, Accounts, Assets, More — matching
  the existing mobile PWA information architecture.
- **Space context.** The current space and currency sit in the header chip;
  spaces use one fixed ink initials tile and never take a configurable colour.
- **Cost-basis honesty.** Assets carry an "At purchase cost" label, the gold
  "At cost" stamp, purchase-price wording, and explicit "not market value"
  helper copy; funded purchases say the account will be debited and that it is
  not an expense.
- **Role-aware UI.** Viewer access hides mutation controls and explains why;
  owner-only actions live in Space settings.
- **No fake zeros.** The empty space shows a guide, and the offline state hides
  balances rather than showing stale figures.

## Files

- `index.html` — page shell, icon sprite, rail, gallery/prototype containers.
- `mockup.css` — showcase chrome, phone frame, and mobile design primitives.
- `mockup.js` — screen definitions, synthetic demo data, and prototype wiring.
- `fonts/` — Hanken Grotesk and Spectral subset files copied from
  `apps/web/public/fonts/` so the mockup works offline.
- `preview.png` — quick screenshot of the Overview prototype screen.

All data in the mockup is synthetic and illustrative; nothing is connected to
the API.
