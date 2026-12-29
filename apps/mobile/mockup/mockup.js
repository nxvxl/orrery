(() => {
  'use strict'

  /* ------------------------------------------------------------------ */
  /* Shared fragments                                                    */
  /* ------------------------------------------------------------------ */

  const icon = (name, cls = '') =>
    `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`

  const brandMark = (cls = '') => `
    <svg class="brand-mark ${cls}" viewBox="0 0 48 48" aria-hidden="true">
      <rect x="1" y="1" width="46" height="46" rx="9" fill="#0A0A0A" stroke="#FFFFFF" stroke-opacity="0.16" />
      <g fill="none" stroke="#FFFFFF" stroke-linecap="round" stroke-width="1.5">
        <ellipse cx="24" cy="24" rx="15.75" ry="5.8" transform="rotate(-26 24 24)" stroke-opacity="0.72" />
        <ellipse cx="24" cy="24" rx="15.75" ry="5.8" transform="rotate(30 24 24)" stroke-opacity="0.34" />
      </g>
      <circle cx="24" cy="24" r="6.2" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="2.05" fill="#0A0A0A" />
      <circle cx="35.8" cy="28" r="1.8" fill="#FFFFFF" />
      <circle cx="12.9" cy="14.75" r="1.45" fill="#FFFFFF" />
    </svg>`

  const statusBar = (theme = 'dark') => `
    <div class="statusbar ${theme === 'light' ? 'status-light' : 'status-dark'}">
      <span>9:41</span>
      <span class="status-icons">
        ${icon('signal')}
        ${icon('wifi')}
        ${icon('battery', 'battery')}
      </span>
    </div>`

  const homeIndicator = (tone) => `<div class="home-indicator ${tone}"></div>`

  const glyph = (tone, iconName, size = '', extra = '') =>
    `<span class="glyph ${size} tone-${tone} ${extra}" aria-hidden="true">${icon(iconName)}</span>`

  const CATEGORY_ICONS = {
    basket: 'basket',
    utensils: 'utensils',
    train: 'train',
    bag: 'bag',
    heart: 'heart',
    bolt: 'zap',
    tv: 'tv',
    plane: 'plane',
    gift: 'gift',
    briefcase: 'briefcase',
    laptop: 'laptop',
    tag: 'tag',
    palette: 'palette',
    home: 'house',
  }

  const catGlyph = (tone, size = '', extra = '') =>
    glyph(tone, CATEGORY_ICONS[tone] || 'tag', size, extra)

  const ACCOUNT_ICONS = {
    bank: ['bank', 'landmark'],
    ewallet: ['ewallet', 'smartphone'],
    cash: ['cash', 'banknote'],
    credit: ['credit', 'credit-card'],
    other: ['other', 'package'],
  }

  const accountGlyph = (type, size = '', extra = '') => {
    const [tone, iconName] = ACCOUNT_ICONS[type] || ACCOUNT_ICONS.other
    return glyph(tone, iconName, size, extra)
  }

  const ASSET_ICONS = {
    gold: ['gold', 'coins'],
    silver: ['silver', 'circle-dollar'],
    stocks: ['stocks', 'trending-up'],
    bonds: ['bonds', 'badge-dollar'],
    property: ['property', 'house'],
    vehicle: ['vehicle', 'car'],
    other: ['other', 'package'],
  }

  const assetGlyph = (assetClass, size = '', extra = '') => {
    const [tone, iconName] = ASSET_ICONS[assetClass] || ASSET_ICONS.other
    return glyph(tone, iconName, size, extra)
  }

  const spaceMark = (initials, tone = 'ink', size = '') =>
    `<span class="space-mark ${tone} ${size}" aria-hidden="true">${initials}</span>`

  const avatar = (tone, initials, size = '') =>
    `<span class="avatar ${tone} ${size}" aria-hidden="true">${initials}</span>`

  const defaultHeader = ({
    spaceName = 'Personal',
    currency = 'USD',
    initials = 'PE',
    showAdd = true,
  } = {}) => `
    ${brandMark()}
    <button type="button" class="space-chip" data-goto="spaceswitcher" aria-label="Switch space">
      ${spaceMark(initials, 'inverse')}
      <span class="space-chip-text"><strong>${spaceName}</strong><small>${currency}</small></span>
      ${icon('chevron-down', 'xs')}
    </button>
    <span class="header-spacer"></span>
    ${
      showAdd
        ? `<button type="button" class="header-add" data-goto="addtransaction" aria-label="Add transaction">${icon('plus')}</button>`
        : ''
    }
    <button type="button" class="header-avatar" data-goto="more" aria-label="Open More">N</button>`

  const TABS = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'transactions', label: 'Activity', icon: 'arrows' },
    { id: 'accounts', label: 'Accounts', icon: 'wallet' },
    { id: 'assets', label: 'Assets', icon: 'gem' },
    { id: 'more', label: 'More', icon: 'menu' },
  ]

  const tabbar = (active) => `
    <nav class="tabbar" aria-label="Primary">
      ${TABS.map(
        (tab) => `
        <button type="button" class="tab ${tab.id === active ? 'active' : ''}" data-goto="${tab.id}">
          <span class="tab-ic">${icon(tab.icon)}</span>
          <span>${tab.label}</span>
        </button>`,
      ).join('')}
    </nav>`

  const appShell = ({ active, content, showAdd = true, space = {} }) => `
    ${statusBar('dark')}
    <header class="app-header">${defaultHeader({ ...space, showAdd })}</header>
    <div class="screen-scroll"><div class="content">${content}</div></div>
    ${tabbar(active)}`

  const appTop = (headerHtml) => `${statusBar('dark')}<header class="app-header">${headerHtml}</header>`

  const modalTop = ({ title, sub, right = '', close = true }) => `
    ${statusBar('dark')}
    <header class="app-header modal-header">
      ${
        close
          ? `<button type="button" class="header-icon" data-back aria-label="Close">${icon('x')}</button>`
          : `<button type="button" class="header-icon" data-back aria-label="Back">${icon('arrow-left')}</button>`
      }
      <div class="header-title">${title}${sub ? `<small>${sub}</small>` : ''}</div>
      ${right || '<span style="width:36px;flex:none"></span>'}
    </header>`

  const txRow = ({
    glyphHtml,
    title,
    meta,
    amount,
    amountClass = '',
    date = '',
    goto = '',
  }) => {
    const tag = goto ? 'button' : 'div'
    const attrs = goto ? `type="button" data-goto="${goto}"` : ''
    return `
      <${tag} class="tx-row" ${attrs}>
        ${glyphHtml}
        <span class="tx-main">
          <span class="tx-title">${title}</span>
          <span class="tx-meta">${meta}</span>
        </span>
        <span class="tx-right">
          <span class="tx-amount ${amountClass}">${amount}</span>
          ${date ? `<span class="tx-date">${date}</span>` : ''}
        </span>
      </${tag}>`
  }

  const menuRow = (iconName, title, meta, goto = '') => {
    const tag = goto ? 'button' : 'div'
    const attrs = goto ? `type="button" data-goto="${goto}"` : ''
    return `
      <${tag} class="menu-row" ${attrs}>
        <span class="glyph neutral" aria-hidden="true">${icon(iconName)}</span>
        <span class="grow">
          <span class="row-title">${title}</span>
          <span class="row-meta">${meta}</span>
        </span>
        ${icon('chevron-right', 'sm chev')}
      </${tag}>`
  }

  const classChip = (tone, iconName, label, selected = false) => `
    <button type="button" class="class-chip ${selected ? 'selected' : ''}" aria-pressed="${selected}">
      ${glyph(tone, iconName)}
      <span>${label}</span>
    </button>`

  /* ------------------------------------------------------------------ */
  /* Data-bearing widgets                                                */
  /* ------------------------------------------------------------------ */

  const netWorthPanel = ({
    net = '$12,750.00',
    accounts = '$7,850.00',
    assets = '$4,900.00',
    assetsShare = 38.4,
    spaceName = 'Personal',
    spaceLabel = 'Personal',
    currency = 'USD',
    accountCount = '4 active accounts',
    assetCount = '4 purchases',
    compact = false,
  }) => {
    const accountsShare = 100 - assetsShare
    const radius = 42
    const circumference = 2 * Math.PI * radius
    const gap = 4
    const accountsLength = Math.max((accountsShare / 100) * circumference - gap, 0)
    const assetsLength = Math.max((assetsShare / 100) * circumference - gap, 0)
    const offset = -((accountsShare / 100) * circumference)

    return `
      <section class="dark-panel" aria-label="Net worth">
        <div class="panel-rules"></div>
        <div class="nw-top">
          <span class="micro on-dark">Net worth</span>
          <span class="on-dark-chip">${spaceLabel} · ${currency}</span>
        </div>
        <div class="nw-main">
          <div class="nw-fig">
            <p class="figure nw-figure" style="${compact ? 'font-size:25px;letter-spacing:-0.03em' : ''}">${net}</p>
            <div class="nw-split">
              <div>
                <span class="legend"><span class="sq accounts"></span>Accounts</span>
                <strong class="accounts-bright">${accounts}</strong>
              </div>
              <div>
                <span class="legend"><span class="sq assets"></span>Assets at cost</span>
                <strong class="assets-bright">${assets}</strong>
              </div>
            </div>
          </div>
          <div class="dial" role="img" aria-label="Net worth mix: accounts ${accountsShare.toFixed(1)} percent, assets ${assetsShare.toFixed(1)} percent">
            <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
              <circle cx="60" cy="60" r="54" stroke="#FFFFFF" stroke-opacity="0.26" stroke-width="1" stroke-dasharray="2 6" />
              <circle cx="60" cy="60" r="42" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="9" />
              <g transform="rotate(-90 60 60)">
                <circle cx="60" cy="60" r="42" stroke="#9AC7F4" stroke-width="9" stroke-dasharray="${accountsLength} ${circumference}" />
                <circle cx="60" cy="60" r="42" stroke="#F4C95D" stroke-width="9" stroke-dasharray="${assetsLength} ${circumference}" stroke-dashoffset="${offset}" />
              </g>
              <circle cx="60" cy="18" r="2.4" fill="#F4C95D" />
              <circle cx="18" cy="60" r="1.8" fill="#9AC7F4" />
            </svg>
            <div class="dial-center">
              <span class="dial-pct">${assetsShare.toFixed(1)}%</span>
              <span class="dial-label">Assets<br />at cost</span>
            </div>
          </div>
        </div>
        <div class="nw-foot">
          <span>${accountCount} · ${assetCount}</span>
          <button type="button" class="link-on-dark" data-goto="accounts">
            Balances ${icon('arrow-up-right', 'xs')}
          </button>
        </div>
      </section>`
  }

  const monthPanel = ({
    month = 'December 2026',
    income = '+$8,650.00',
    expenses = '−$2,497.16',
    net = '+$6,152.84',
    rate = '71.1%',
    expenseWidth = 28.9,
    nextDisabled = true,
  } = {}) => `
    <section class="panel" aria-label="${month} summary">
      <div class="month-head">
        <button type="button" class="icon-ghost" aria-label="Previous month">${icon('chevron-left')}</button>
        <div class="mid">
          <h2>${month}</h2>
          <p class="micro">Month in review</p>
        </div>
        <button type="button" class="icon-ghost ${nextDisabled ? 'muted' : ''}" aria-label="Next month" ${nextDisabled ? 'disabled' : ''}>${icon('chevron-right')}</button>
      </div>
      <div class="month-body">
        <div class="flow-row"><span>Income</span><strong class="income-text">${income}</strong></div>
        <div class="bar-track"><span class="bar-fill income" style="width:100%"></span></div>
        <div class="flow-row"><span>Expenses</span><strong class="expense-text">${expenses}</strong></div>
        <div class="bar-track"><span class="bar-fill expense" style="width:${expenseWidth}%"></span></div>
        <div class="month-split">
          <div>
            <p class="micro">Net saved</p>
            <p class="month-figure figure">${net}</p>
          </div>
          <div>
            <p class="micro">Savings rate</p>
            <p class="month-figure figure">${rate}</p>
          </div>
        </div>
      </div>
    </section>`

  const allocationBar = ({ gold = 26.5, silver = 4.1, stocks = 49.0, bonds = 20.4 } = {}) => `
    <div class="alloc-bar" role="img" aria-label="Asset allocation by class">
      <span class="fill-gold" style="width:${gold}%"></span>
      <span class="fill-silver" style="width:${silver}%"></span>
      <span class="fill-stocks" style="width:${stocks}%"></span>
      <span class="fill-bonds" style="width:${bonds}%"></span>
    </div>
    <ul class="alloc-legend">
      <li><span class="sq fill-gold"></span><span class="name">Gold</span><span class="pct">${gold.toFixed(1)}%</span></li>
      <li><span class="sq fill-silver"></span><span class="name">Silver</span><span class="pct">${silver.toFixed(1)}%</span></li>
      <li><span class="sq fill-stocks"></span><span class="name">Stocks</span><span class="pct">${stocks.toFixed(1)}%</span></li>
      <li><span class="sq fill-bonds"></span><span class="name">Bonds</span><span class="pct">${bonds.toFixed(1)}%</span></li>
    </ul>`

  /* ------------------------------------------------------------------ */
  /* Screens                                                             */
  /* ------------------------------------------------------------------ */

  const overviewContent = () => `
    <div class="page-head">
      <div>
        <h1>Overview</h1>
        <p class="page-sub"><strong>Personal</strong> · USD · December 2026</p>
      </div>
    </div>

    <div class="stack">
      ${netWorthPanel({})}

      ${monthPanel({})}

      <section class="panel" aria-label="Recent activity">
        <div class="panel-head">
          <h2 class="panel-title">Recent activity</h2>
          <button type="button" class="text-link" data-goto="transactions">
            All activity ${icon('arrow-right', 'xs')}
          </button>
        </div>
        <ul class="plain-list">
          ${txRow({
            glyphHtml: catGlyph('basket', 'sm'),
            title: 'Weekend market run',
            meta: 'Groceries · Everyday Wallet',
            amount: '−$86.42',
            amountClass: 'expense-text',
            date: 'Dec 27',
            goto: 'transactiondetail',
          })}
          ${txRow({
            glyphHtml: catGlyph('utensils', 'sm'),
            title: 'Late lunch with Mira',
            meta: 'Dining · Travel Card',
            amount: '−$42.80',
            amountClass: 'expense-text',
            date: 'Dec 26',
          })}
          ${txRow({
            glyphHtml: catGlyph('gift', 'sm'),
            title: 'From Mom',
            meta: 'Gifts received · Cash',
            amount: '+$150.00',
            amountClass: 'income-text',
            date: 'Dec 24',
          })}
          ${txRow({
            glyphHtml: catGlyph('train', 'sm'),
            title: 'Train and bus top-up',
            meta: 'Transport · Everyday Wallet',
            amount: '−$18.50',
            amountClass: 'expense-text',
            date: 'Dec 23',
          })}
        </ul>
      </section>

      <section class="panel" aria-label="Assets at purchase cost">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Assets</h2>
            <p class="micro" style="margin-top:2px">At purchase cost</p>
          </div>
          <button type="button" class="text-link" data-goto="assets">
            All assets ${icon('arrow-right', 'xs')}
          </button>
        </div>
        <div class="panel-body">
          <div class="asset-total-head">
            <div>
              <p class="figure asset-total" style="font-size:27px">$4,900.00</p>
              <p class="asset-total-sub">4 purchase lots · Not market value</p>
            </div>
            <span class="stamp">At cost</span>
          </div>
          <div style="margin-top:12px">${allocationBar({})}</div>
        </div>
      </section>
    </div>`

  const signinScreen = () => `
    ${statusBar('light')}
    <div class="screen-scroll">
      <div class="auth-content">
        <div class="auth-brand">
          ${brandMark()}
          <div class="auth-wordmark">
            <strong>Orrery</strong>
            <small>PRIVATE LEDGER</small>
          </div>
        </div>
        <h1 class="auth-headline">Every account,<br />in its own orbit.</h1>
        <p class="auth-copy">A calm, private ledger for income, expenses, and what you own — alone or in a shared space.</p>
        <div class="auth-form">
          <div class="segmented" role="tablist" aria-label="Account mode">
            <button type="button" class="active" data-goto="overview">Sign in</button>
            <button type="button">Create account</button>
          </div>
          <div class="field-group">
            <label class="field-label" for="mock-user">Username</label>
            <div class="field" id="mock-user">noval</div>
          </div>
          <div class="field-group">
            <label class="field-label" for="mock-pass">Password</label>
            <div class="field" id="mock-pass">••••••••••••</div>
          </div>
          <button type="button" class="btn btn-primary btn-block" style="margin-top:14px" data-goto="overview">
            Sign in
          </button>
        </div>
        <div class="auth-footer">
          ${icon('shield', 'sm')}
          <span>No email needed. Password recovery isn't available yet, so keep your password safe. Your books stay visible only to you and the people you invite.</span>
        </div>
      </div>
    </div>`

  const onboardingScreen = () => `
    ${statusBar('light')}
    <div class="screen-scroll">
      <div class="content" style="padding:18px 22px 28px">
        <div class="onboard-top">
          <div class="onboard-brand">${brandMark()}<strong>Orrery</strong></div>
          <span class="chip chip-outline">Step 1 of 1</span>
        </div>
        <h1 class="onboard-title">Set up your<br />Personal space</h1>
        <p class="onboard-copy">Choose the base currency and timezone for your default space. Every amount in this space uses this currency.</p>
        <div style="margin-top:18px">
          <div class="field-group">
            <label class="field-label">Space name</label>
            <div class="field muted-field">
              <span class="grow"><strong>Personal</strong></span>
              ${icon('check', 'sm')}
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Base currency</label>
            <button type="button" class="field">
              <span class="grow"><strong>USD — US dollar</strong></span>
              ${icon('chevron-down', 'sm chev')}
            </button>
            <p class="helper">${icon('info')} One currency per space. Changeable until you add an account or asset.</p>
          </div>
          <div class="field-group">
            <label class="field-label">Timezone</label>
            <button type="button" class="field">
              <span class="grow"><strong>Asia/Jakarta (GMT+7)</strong></span>
              ${icon('chevron-down', 'sm chev')}
            </button>
          </div>
        </div>
        <div class="seed-note">
          ${icon('tag', 'sm')}
          <span><strong>15 default categories are ready.</strong> Salary, Groceries, Housing, Transport and more. You can rename, archive, or add your own later.</span>
        </div>
        <button type="button" class="btn btn-primary btn-block" style="margin-top:16px" data-goto="overview">
          Finish setup
        </button>
        <p class="helper" style="margin-top:10px">You can create more spaces later, each with its own currency and books.</p>
      </div>
    </div>`

  const addTransactionScreen = () => `
    ${modalTop({
      title: 'Add transaction',
      sub: 'Personal · USD',
      right: `<button type="button" class="header-icon" aria-label="More options">${icon('ellipsis')}</button>`,
    })}
    <div class="screen-scroll">
      <div class="content modal-body">
        <div class="segmented" role="tablist" aria-label="Transaction type">
          <button type="button" class="active">Expense</button>
          <button type="button">Income</button>
          <button type="button">Transfer</button>
        </div>

        <div class="field-group" style="margin-top:13px">
          <label class="field-label">Amount</label>
          <div class="amount-box">
            <span class="currency-chip">USD</span>
            <span class="amount-value figure"><span class="cur">$</span>86.42</span>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Category</label>
          <button type="button" class="field">
            ${catGlyph('basket', 'sm')}
            <span class="grow"><strong>Groceries</strong><small>Expense category</small></span>
            ${icon('chevron-down', 'sm chev')}
          </button>
        </div>

        <div class="field-group">
          <label class="field-label">Date</label>
          <button type="button" class="field">
            ${icon('calendar', 'sm')}
            <span class="grow"><strong>Dec 28, 2026</strong><small>Today · space timezone</small></span>
            ${icon('chevron-down', 'sm chev')}
          </button>
        </div>

        <div class="field-group">
          <label class="field-label">Paid from</label>
          <button type="button" class="field">
            ${accountGlyph('ewallet', 'sm')}
            <span class="grow"><strong>Everyday Wallet</strong><small>Balance $412.50</small></span>
            ${icon('chevron-down', 'sm chev')}
          </button>
        </div>

        <div class="field-group">
          <label class="field-label">Note <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--ink-faint)">(optional)</span></label>
          <div class="field textarea">Weekend market run</div>
        </div>

        <p class="helper">${icon('info')} Saving updates Everyday Wallet and this month's summary. Duplicate taps are ignored while the entry saves.</p>
      </div>
    </div>
    <footer class="modal-footer">
      <button type="button" class="btn btn-primary" data-goto="overview">Save expense</button>
    </footer>`

  const transactionsContent = () => `
    <div class="page-head">
      <div>
        <h1>Transactions</h1>
        <p class="page-sub"><strong>Personal</strong> · newest first</p>
      </div>
    </div>

    <section class="dark-panel" aria-label="Cash flow for December 2026" style="padding:11px 13px 12px">
      <div class="panel-rules"></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <button type="button" class="link-on-dark" aria-label="Previous month">${icon('chevron-left', 'xs')}</button>
        <span class="micro on-dark">December 2026</span>
        <button type="button" class="link-on-dark" style="opacity:.4" aria-label="Next month" disabled>${icon('chevron-right', 'xs')}</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px">
        <div>
          <p class="micro on-dark" style="margin-bottom:3px">Income</p>
          <p class="figure income-bright" style="margin:0;font-size:17px;line-height:1.05;letter-spacing:-0.03em">+$8,650.00</p>
        </div>
        <div>
          <p class="micro on-dark" style="margin-bottom:3px">Expenses</p>
          <p class="figure expense-bright" style="margin:0;font-size:17px;line-height:1.05;letter-spacing:-0.03em">−$2,497.16</p>
        </div>
        <div>
          <p class="micro on-dark" style="margin-bottom:3px">Net</p>
          <p class="figure" style="margin:0;font-size:17px;line-height:1.05;letter-spacing:-0.03em;color:#fff">+$6,152.84</p>
        </div>
      </div>
    </section>

    <div style="display:flex;gap:8px;margin-top:12px">
      <div class="field" style="flex:1;color:var(--ink-faint)">
        ${icon('search', 'sm')}
        <span class="grow">Search notes</span>
      </div>
      <button type="button" class="icon-ghost bordered" aria-label="Filter transactions">${icon('sliders')}</button>
    </div>

    <div style="display:flex;gap:6px;margin:9px 0 12px;flex-wrap:wrap">
      <button type="button" class="chip chip-ink" style="border:0;height:26px;padding:0 9px">All</button>
      <button type="button" class="chip chip-outline" style="height:26px;padding:0 9px">Expense</button>
      <button type="button" class="chip chip-outline" style="height:26px;padding:0 9px">Income</button>
      <button type="button" class="chip chip-outline" style="height:26px;padding:0 9px">Transfer</button>
    </div>

    <section class="panel" aria-label="Transactions">
      <div class="day-head"><p class="micro">Sun · Dec 27</p></div>
      ${txRow({
        glyphHtml: catGlyph('basket', 'sm'),
        title: 'Weekend market run',
        meta: 'Groceries · Everyday Wallet',
        amount: '−$86.42',
        amountClass: 'expense-text',
        goto: 'transactiondetail',
      })}
      <div class="day-head"><p class="micro">Sat · Dec 26</p></div>
      ${txRow({
        glyphHtml: catGlyph('utensils', 'sm'),
        title: 'Late lunch with Mira',
        meta: 'Dining · Travel Card',
        amount: '−$42.80',
        amountClass: 'expense-text',
        date: 'Card',
      })}
      <div class="day-head"><p class="micro">Thu · Dec 24</p></div>
      ${txRow({
        glyphHtml: catGlyph('gift', 'sm'),
        title: 'From Mom',
        meta: 'Gifts received · Cash',
        amount: '+$150.00',
        amountClass: 'income-text',
        date: 'Income',
      })}
      <div class="day-head"><p class="micro">Wed · Dec 23</p></div>
      ${txRow({
        glyphHtml: catGlyph('train', 'sm'),
        title: 'Train and bus top-up',
        meta: 'Transport · Everyday Wallet',
        amount: '−$18.50',
        amountClass: 'expense-text',
      })}
      <div class="day-head"><p class="micro">Mon · Dec 21</p></div>
      ${txRow({
        glyphHtml: catGlyph('bag', 'sm'),
        title: 'Winter overshirt',
        meta: 'Shopping · Travel Card',
        amount: '−$128.00',
        amountClass: 'expense-text',
      })}
      <div class="day-head"><p class="micro">Sat · Dec 19</p></div>
      ${txRow({
        glyphHtml: glyph('transfer', 'arrows', 'sm'),
        title: 'Wallet top-up',
        meta: 'Main Bank → Everyday Wallet',
        amount: '$300.00',
        amountClass: 'transfer-text',
        date: 'Transfer',
      })}
      <div class="day-head"><p class="micro">Fri · Dec 18</p></div>
      ${txRow({
        glyphHtml: catGlyph('bolt', 'sm'),
        title: 'Electricity & water',
        meta: 'Utilities · Main Bank',
        amount: '−$96.30',
        amountClass: 'expense-text',
      })}
      <div class="day-head"><p class="micro">Tue · Dec 15</p></div>
      ${txRow({
        glyphHtml: catGlyph('heart', 'sm'),
        title: 'Pharmacy and vitamins',
        meta: 'Health · Main Bank',
        amount: '−$64.00',
        amountClass: 'expense-text',
      })}
    </section>`

  const transactionDetailScreen = () => `
    ${modalTop({
      title: 'Transaction',
      sub: 'Personal · USD',
      close: false,
      right: `<button type="button" class="header-icon" data-goto="addtransaction" aria-label="Edit transaction">${icon('pencil')}</button>`,
    })}
    <div class="screen-scroll">
      <div class="content">
        <div class="tx-hero">
          <div class="tx-hero-top">
            ${catGlyph('basket', 'lg')}
            <span class="chip chip-expense">Expense</span>
          </div>
          <h1 class="tx-hero-title">Weekend market run</h1>
          <p class="tx-hero-amount figure expense-text">−$86.42</p>
          <p class="tx-hero-meta">Sunday, December 27, 2026 · Personal</p>
        </div>

        <section class="panel" style="margin-top:14px">
          <dl class="detail-list" style="margin:0">
            <div class="detail-row">
              <dt>Paid from</dt>
              <dd>Everyday Wallet<small>E-wallet · Balance $412.50</small></dd>
            </div>
            <div class="detail-row">
              <dt>Category</dt>
              <dd>Groceries<small>Expense category</small></dd>
            </div>
            <div class="detail-row">
              <dt>Date</dt>
              <dd>Dec 27, 2026</dd>
            </div>
            <div class="detail-row">
              <dt>Note</dt>
              <dd>Weekend market run</dd>
            </div>
          </dl>
        </section>

        <div class="impact-note">
          ${icon('info', 'sm')}
          <span>This expense reduced <strong>Everyday Wallet</strong> by <strong>$86.42</strong>. It counts toward December's expenses, not transfers or assets.</span>
        </div>

        <div class="stack" style="margin-top:14px">
          <button type="button" class="btn btn-secondary btn-block" data-goto="addtransaction">
            ${icon('pencil')} Edit transaction
          </button>
          <button type="button" class="btn btn-danger-soft btn-block">
            ${icon('trash')} Delete transaction
          </button>
        </div>
        <p class="helper" style="margin-top:10px">${icon('lock')} Deleting asks for confirmation first. Balances and the monthly summary update when it commits.</p>
      </div>
    </div>
    ${tabbar('transactions')}`

  const accountsScreen = () =>
    appShell({
      active: 'accounts',
      content: `
        <div class="page-head">
          <div>
            <h1>Accounts</h1>
            <p class="page-sub"><strong>Personal</strong> · 4 active · 1 archived</p>
          </div>
        </div>

        <div class="stack">
          <section class="dark-panel" aria-label="Account total">
            <div class="panel-rules"></div>
            <div class="nw-top">
              <span class="micro on-dark">Account total</span>
              <span class="on-dark-chip">Personal · USD</span>
            </div>
            <p class="figure" style="margin:8px 0 0;font-size:33px;line-height:1;letter-spacing:-0.04em;color:#fff">$7,850.00</p>
            <div class="nw-split" style="margin-top:12px">
              <div>
                <span class="legend">Active accounts</span>
                <strong class="accounts-bright">$7,600.00</strong>
              </div>
              <div>
                <span class="legend">Archived</span>
                <strong class="accounts-bright">$250.00</strong>
              </div>
            </div>
            <p style="margin:9px 0 0;font-size:9.5px;line-height:13px;color:rgba(255,255,255,.56)">Archived accounts still count toward totals and net worth.</p>
          </section>

          <button type="button" class="btn btn-secondary btn-block">${icon('plus')} Add account</button>

          <div class="section-label" style="margin-top:2px">
            <p class="micro">Active · 4</p>
            <span style="font-size:9.5px;color:var(--ink-faint)">Derived balances</span>
          </div>
          <section class="panel" aria-label="Active accounts">
            <div class="plain-list">
              <div class="list-row">
                ${accountGlyph('bank', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Main Bank</span></div>
                  <span class="row-meta">Bank account</span>
                </div>
                <div class="row-right"><span class="row-value">$7,240.50</span></div>
              </div>
              <div class="list-row">
                ${accountGlyph('ewallet', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Everyday Wallet</span></div>
                  <span class="row-meta">E-wallet</span>
                </div>
                <div class="row-right"><span class="row-value">$412.50</span></div>
              </div>
              <div class="list-row">
                ${accountGlyph('cash', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Cash</span></div>
                  <span class="row-meta">Cash on hand</span>
                </div>
                <div class="row-right"><span class="row-value">$80.00</span></div>
              </div>
              <div class="list-row">
                ${accountGlyph('credit', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Travel Card</span><span class="chip chip-expense">Card</span></div>
                  <span class="row-meta">Credit card · Balance owed</span>
                </div>
                <div class="row-right"><span class="row-value expense-text">−$133.00</span></div>
              </div>
            </div>
          </section>

          <div class="section-label">
            <p class="micro">Archived · 1</p>
          </div>
          <section class="panel" aria-label="Archived accounts">
            <div class="plain-list">
              <div class="list-row muted-row">
                ${accountGlyph('bank', 'sm', 'muted')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Rainy Day Savings</span><span class="chip chip-neutral">Archived</span></div>
                  <span class="row-meta">Bank account · Counts in totals</span>
                </div>
                <div class="row-right"><span class="row-value">$250.00</span></div>
              </div>
            </div>
          </section>

          <p class="helper" style="padding:0 2px;margin-top:2px">${icon('info')} Balances are derived from opening balance and every transaction, transfer, and funded asset purchase.</p>
        </div>`,
    })

  const assetsScreen = () =>
    appShell({
      active: 'assets',
      content: `
        <div class="page-head">
          <div>
            <h1>Assets</h1>
            <p class="page-sub"><strong>Personal</strong> · Valued at purchase cost</p>
          </div>
        </div>

        <div class="stack">
          <section class="panel" aria-label="Asset total at purchase cost">
            <div class="panel-body">
              <div class="asset-total-head">
                <div>
                  <p class="micro">Total assets · purchase price</p>
                  <p class="figure asset-total">$4,900.00</p>
                  <p class="asset-total-sub">4 purchase lots · Not a market valuation</p>
                </div>
                <span class="stamp">At cost</span>
              </div>
              <div style="margin-top:12px">${allocationBar({})}</div>
            </div>
          </section>

          <button type="button" class="btn btn-secondary btn-block" data-goto="addasset">
            ${icon('plus')} Record a purchase
          </button>

          <div class="section-label" style="margin-top:2px">
            <p class="micro">Purchase lots · 4</p>
            <span style="font-size:9.5px;color:var(--ink-faint)">Newest first</span>
          </div>
          <section class="panel" aria-label="Asset purchases">
            <div class="plain-list">
              <div class="list-row">
                ${assetGlyph('gold', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Antam gold bar</span></div>
                  <span class="row-meta">Gold · 10 g · Paid from Main Bank</span>
                </div>
                <div class="row-right">
                  <span class="row-value">$1,300.00</span>
                  <span class="row-sub">Nov 18, 2026</span>
                </div>
              </div>
              <div class="list-row">
                ${assetGlyph('silver', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Silver maple coins</span></div>
                  <span class="row-meta">Silver · 3 coins · Paid from Cash</span>
                </div>
                <div class="row-right">
                  <span class="row-value">$200.00</span>
                  <span class="row-sub">Oct 24, 2026</span>
                </div>
              </div>
              <div class="list-row">
                ${assetGlyph('stocks', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Global index fund</span></div>
                  <span class="row-meta">Stocks · 14.2 units · Paid from Main Bank</span>
                </div>
                <div class="row-right">
                  <span class="row-value">$2,400.00</span>
                  <span class="row-sub">Sep 5, 2026</span>
                </div>
              </div>
              <div class="list-row">
                ${assetGlyph('bonds', 'sm')}
                <div class="grow">
                  <div class="row-title"><span class="truncate">Retail bond series 0012</span></div>
                  <span class="row-meta">Bonds · 10 units · Paid from Main Bank</span>
                </div>
                <div class="row-right">
                  <span class="row-value">$1,000.00</span>
                  <span class="row-sub">Aug 19, 2026</span>
                </div>
              </div>
            </div>
          </section>

          <p class="helper" style="padding:0 2px;margin-top:2px">${icon('info')} Assets are tracked at purchase price only. Orrery does not show live prices, gains, or market value.</p>
        </div>`,
    })

  const addAssetScreen = () => `
    ${modalTop({ title: 'Record a purchase', sub: 'Personal · USD' })}
    <div class="screen-scroll">
      <div class="content modal-body">
        <div class="field-group">
          <label class="field-label">Asset name</label>
          <div class="field"><span class="grow"><strong>Antam gold bar</strong></span></div>
        </div>

        <div class="field-group" style="margin-top:12px">
          <label class="field-label">Class</label>
          <div class="class-grid" role="group" aria-label="Asset class">
            ${classChip('gold', 'coins', 'Gold', true)}
            ${classChip('silver', 'circle-dollar', 'Silver')}
            ${classChip('stocks', 'trending-up', 'Stocks')}
            ${classChip('bonds', 'badge-dollar', 'Bonds')}
            ${classChip('property', 'house', 'Property')}
            ${classChip('vehicle', 'car', 'Vehicle')}
            ${classChip('other', 'package', 'Other')}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Purchase price (total paid)</label>
          <div class="amount-box compact">
            <span class="currency-chip">USD</span>
            <span class="amount-value figure"><span class="cur">$</span>1,300.00</span>
          </div>
          <p class="helper">${icon('info')} Used for asset totals and net worth. Not a live value.</p>
        </div>

        <div class="field-group">
          <label class="field-label">Purchase date</label>
          <button type="button" class="field">
            ${icon('calendar', 'sm')}
            <span class="grow"><strong>Nov 18, 2026</strong></span>
            ${icon('chevron-down', 'sm chev')}
          </button>
        </div>

        <div class="two-col" style="margin-top:11px">
          <div>
            <label class="field-label">Quantity <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--ink-faint)">(optional)</span></label>
            <div class="field">10</div>
          </div>
          <div>
            <label class="field-label">Unit <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--ink-faint)">(optional)</span></label>
            <div class="field">g</div>
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Paid from</label>
          <button type="button" class="field">
            ${accountGlyph('bank', 'sm')}
            <span class="grow"><strong>Main Bank</strong><small>Balance $7,240.50</small></span>
            ${icon('chevron-down', 'sm chev')}
          </button>
          <p class="helper">${icon('info')} Main Bank will be debited $1,300.00. This is an asset conversion, not an expense.</p>
        </div>

        <div class="field-group">
          <label class="field-label">Note <span style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--ink-faint)">(optional)</span></label>
          <div class="field">Certified fine gold, bought at the mint counter.</div>
        </div>
      </div>
    </div>
    <footer class="modal-footer">
      <button type="button" class="btn btn-primary" data-goto="assets">Save purchase</button>
    </footer>`

  const categoryRow = ({ tone, iconName, name, chip, archived = false }) => `
    <div class="list-row" style="min-height:46px;padding:7px 12px">
      ${glyph(tone, iconName, 'sm', archived ? 'muted' : '')}
      <div class="grow">
        <div class="row-title"><span class="truncate">${name}</span>${chip}</div>
        <span class="row-meta">${archived ? 'Custom category · Hidden from new entries' : chip.includes('Custom') ? 'Custom category' : 'Default category'}</span>
      </div>
      <button type="button" class="ellipsis-btn" aria-label="Edit ${name}">${icon('ellipsis')}</button>
    </div>`

  const categoriesScreen = () => `
    ${modalTop({
      title: 'Categories',
      sub: 'Personal · income & expense labels',
      close: false,
      right: `<button type="button" class="header-icon" aria-label="Add category">${icon('plus')}</button>`,
    })}
    <div class="screen-scroll">
      <div class="content">
        <div class="segmented" style="margin-bottom:12px" role="tablist" aria-label="Category kind">
          <button type="button" class="active">Expense</button>
          <button type="button">Income</button>
        </div>

        <section class="panel" aria-label="Expense categories">
          <div class="plain-list">
            ${categoryRow({ tone: 'basket', iconName: 'basket', name: 'Groceries', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'utensils', iconName: 'utensils', name: 'Dining', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'home', iconName: 'house', name: 'Housing', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'train', iconName: 'train', name: 'Transport', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'bag', iconName: 'bag', name: 'Shopping', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'heart', iconName: 'heart', name: 'Health', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'bolt', iconName: 'zap', name: 'Utilities', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'tv', iconName: 'tv', name: 'Subscriptions', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'plane', iconName: 'plane', name: 'Travel', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'tag', iconName: 'tag', name: 'Other', chip: '<span class="chip chip-outline">Default</span>' })}
            ${categoryRow({ tone: 'laptop', iconName: 'laptop', name: 'Home office', chip: '<span class="chip chip-neutral">Custom</span>' })}
            ${categoryRow({ tone: 'palette', iconName: 'palette', name: 'Hobbies', chip: '<span class="chip chip-neutral">Custom</span><span class="chip chip-neutral">Archived</span>', archived: true })}
          </div>
        </section>

        <p class="helper" style="padding:0 2px;margin-top:12px">${icon('info')} Default categories can be renamed or archived, never deleted. A custom category in use needs a same-kind replacement before deletion, or archive it instead.</p>
      </div>
    </div>
    ${tabbar('more')}`

  const spaceswitcherScreen = () => `
    ${appShell({ active: 'overview', content: overviewContent() })}
    <button type="button" class="overlay-scrim" data-back aria-label="Close space switcher"></button>
    <section class="sheet" role="dialog" aria-label="Your spaces">
      <div class="sheet-handle"></div>
      <div class="sheet-head">
        <div>
          <h2>Your spaces</h2>
          <p class="micro">3 spaces · one ledger each</p>
        </div>
        <button type="button" class="icon-ghost" data-back aria-label="Close">${icon('x')}</button>
      </div>
      <ul class="sheet-list">
        <li>
          <button type="button" class="sheet-row active" data-back>
            ${spaceMark('PE', 'ink')}
            <span class="grow"><strong>Personal</strong><small>USD · Owner · 1 member</small></span>
            <span class="check">${icon('check', 'sm')}</span>
          </button>
        </li>
        <li>
          <button type="button" class="sheet-row">
            ${spaceMark('HF', 'ink')}
            <span class="grow"><strong>Home &amp; Family</strong><small>IDR · Owner · 3 members</small></span>
          </button>
        </li>
        <li>
          <button type="button" class="sheet-row">
            ${spaceMark('ST', 'ink')}
            <span class="grow"><strong>Studio</strong><small>EUR · Owner · 1 member</small></span>
          </button>
        </li>
      </ul>
      <button type="button" class="dashed-row">${icon('plus', 'sm')} Create a new space</button>
      <div class="sheet-actions">
        <button type="button" class="text-link" data-goto="spacesettings">
          ${icon('settings', 'xs')} Space settings &amp; members
        </button>
        <span class="chip chip-outline">Inbox · empty</span>
      </div>
      <p class="sheet-note">Switching spaces resets navigation to that space's overview and loads its own currency, accounts, categories, and members.</p>
    </section>`

  const spacesettingsScreen = () => `
    ${modalTop({
      title: 'Space settings',
      sub: 'Home & Family · Owner',
      close: false,
      right: `<button type="button" class="header-icon" aria-label="Invite member">${icon('user-plus')}</button>`,
    })}
    <div class="screen-scroll">
      <div class="content">
        <section class="panel">
          <div class="space-id-row">
            ${spaceMark('HF', 'ink', 'lg')}
            <div class="grow">
              <h2>Home &amp; Family</h2>
              <p>IDR · Asia/Jakarta (GMT+7)</p>
            </div>
            <span class="chip chip-ink">Owner</span>
          </div>
        </section>

        <div class="section-label"><p class="micro">Space</p></div>
        <section class="panel" aria-label="Space settings">
          <div class="settings-row">
            <div class="grow"><span class="label">Rename space</span></div>
            <span class="value">Home &amp; Family</span>
            ${icon('chevron-right', 'sm chev')}
          </div>
          <div class="settings-row">
            <div class="grow"><span class="label">Timezone</span></div>
            <span class="value">Asia/Jakarta</span>
            ${icon('chevron-right', 'sm chev')}
          </div>
          <div class="settings-row">
            <div class="grow">
              <span class="label">Base currency</span>
              <span class="sub">Locked — accounts and assets exist</span>
            </div>
            <span class="value">IDR</span>
            ${icon('lock', 'sm lock')}
          </div>
        </section>

        <div class="section-label">
          <p class="micro">Members · 3</p>
          <button type="button" class="text-link">${icon('user-plus', 'xs')} Invite</button>
        </div>
        <section class="panel" aria-label="Members">
          <div class="member-row">
            ${avatar('ink', 'N')}
            <div class="grow">
              <div class="name">Noval <span class="chip chip-ink">You</span></div>
              <span class="handle">@noval</span>
            </div>
            <span class="chip chip-outline">Owner</span>
          </div>
          <div class="member-row">
            ${avatar('graphite', 'MC')}
            <div class="grow">
              <div class="name">Mira Chen</div>
              <span class="handle">@mira</span>
            </div>
            <span class="chip chip-outline">Editor</span>
            ${icon('chevron-right', 'sm chev')}
          </div>
          <div class="member-row">
            ${avatar('mist', 'RP')}
            <div class="grow">
              <div class="name">Raka Pratama</div>
              <span class="handle">@raka</span>
            </div>
            <span class="chip chip-outline">Viewer</span>
            ${icon('chevron-right', 'sm chev')}
          </div>
        </section>

        <div class="section-label"><p class="micro">Pending invitation · 1</p></div>
        <section class="panel">
          <div class="member-row">
            ${avatar('mist', 'DI')}
            <div class="grow">
              <div class="name">dita</div>
              <span class="handle">@dita · Viewer · Expires in 5 days</span>
            </div>
            <button type="button" class="btn btn-sm btn-danger-soft">Revoke</button>
          </div>
        </section>

        <div class="section-label"><p class="micro">Invite by username</p></div>
        <section class="panel invite-card">
          <div class="field placeholder">
            ${icon('user', 'sm field-icon')}
            <span class="grow">username</span>
          </div>
          <div class="segmented" role="group" aria-label="Invitation role">
            <button type="button" class="active">Editor</button>
            <button type="button">Viewer</button>
          </div>
          <p class="helper" style="margin-top:7px">${icon('info')} Invitations expire after 7 days. No access is granted until accepted.</p>
          <button type="button" class="btn btn-secondary btn-block">Send invite</button>
        </section>

        <div class="section-label"><p class="micro">Owner actions</p></div>
        <section class="panel">
          <div class="danger-note">
            <span><strong style="display:block;color:var(--ink)">Delete space</strong>Removes all data for every member.</span>
            <button type="button" class="btn btn-sm btn-danger-soft">Delete</button>
          </div>
        </section>

        <p class="helper" style="padding:0 2px;margin-top:12px">${icon('shield')} Owners can transfer ownership to an editor before leaving. Role changes take effect on the next request.</p>
      </div>
    </div>
    ${tabbar('more')}`

  const moreScreen = () =>
    appShell({
      active: 'more',
      content: `
        <div class="page-head">
          <div>
            <h1>More</h1>
            <p class="page-sub"><strong>Noval</strong> · @noval</p>
          </div>
        </div>

        <div class="stack">
          <section class="panel">
            <div class="profile-card">
              ${avatar('ink', 'N', 'lg')}
              <div class="grow">
                <div class="name">Noval</div>
                <div class="handle">@noval · Personal owner</div>
              </div>
              ${icon('chevron-right', 'sm chev')}
            </div>
          </section>

          <div class="section-label" style="margin-top:2px"><p class="micro">Manage</p></div>
          <section class="panel" aria-label="Manage">
            ${menuRow('tag', 'Categories', '15 default · 2 custom', 'categories')}
            ${menuRow('users', 'Space settings', 'Home & Family · Owner', 'spacesettings')}
            ${menuRow('mail', 'Invitation inbox', 'No pending invitations')}
            ${menuRow('user', 'Account settings', 'Display name, password')}
          </section>

          <div class="section-label"><p class="micro">Session</p></div>
          <section class="panel" aria-label="Session">
            ${menuRow('lock', 'Change password', 'Revokes every session')}
            <div style="padding:10px 12px 12px;border-top:1px solid rgb(214 214 211 / 0.75)">
              <button type="button" class="btn btn-danger-soft btn-block" data-goto="signin">
                ${icon('logout')} Sign out
              </button>
            </div>
          </section>

          <div class="privacy-note">
            ${icon('shield', 'sm')}
            <span>No analytics and no bank connections. Your books are visible only to members of each space, and assets stay at purchase cost.</span>
          </div>
          <p class="micro" style="text-align:center;margin-top:2px">Orrery mobile · UI mockup</p>
        </div>`,
    })

  const emptyScreen = () =>
    appShell({
      active: 'overview',
      showAdd: false,
      space: { spaceName: 'Studio', currency: 'EUR', initials: 'ST' },
      content: `
        <div class="page-head">
          <div>
            <h1>Overview</h1>
            <p class="page-sub"><strong>Studio</strong> · EUR · December 2026</p>
          </div>
        </div>

        <section class="dark-panel empty-hero" aria-label="Empty space guide">
          <div class="panel-rules"></div>
          <span class="on-dark-chip">Studio · EUR</span>
          <h2 class="empty-title">A clean ledger,<br />ready when you are.</h2>
          <p class="empty-copy">Add an account, record your first entry, then track what you own — all in this space. Nothing here is a fake zero.</p>
          <button type="button" class="btn btn-accent btn-block">${icon('plus')} Add your first account</button>
          <ol class="steps">
            <li>
              <span class="step-num">1</span>
              <div><strong>Add an account</strong><small>Bank, e-wallet, cash, card, or other.</small></div>
            </li>
            <li>
              <span class="step-num">2</span>
              <div><strong>Record income or an expense</strong><small>Pick a category and the account it touches.</small></div>
            </li>
            <li>
              <span class="step-num">3</span>
              <div><strong>Add asset purchases</strong><small>Track what you paid, at cost.</small></div>
            </li>
          </ol>
        </section>`,
    })

  const offlineScreen = () =>
    appShell({
      active: 'overview',
      showAdd: false,
      content: `
        <div class="page-head">
          <div>
            <h1>Overview</h1>
            <p class="page-sub"><strong>Personal</strong> · USD</p>
          </div>
        </div>

        <section class="panel state-panel" aria-label="Live data unavailable">
          <span class="glyph neutral" style="width:44px;height:44px">${icon('wifi-off', 'md')}</span>
          <h2>Live data is unavailable</h2>
          <p>Orrery can't reach the server. Balances aren't shown because they might be out of date.</p>
          <button type="button" class="btn btn-primary">${icon('refresh')} Try again</button>
          <span class="state-meta">${icon('info', 'xs')} Nothing was changed. Entries need a connection.</span>
        </section>

        <div class="privacy-note">
          ${icon('shield', 'sm')}
          <span>No financial data is saved for offline use. The app shell opens, but live balances require a connection.</span>
        </div>`,
    })

  const viewerScreen = () =>
    appShell({
      active: 'overview',
      showAdd: false,
      space: { spaceName: 'Home & Family', currency: 'IDR', initials: 'HF' },
      content: `
        <div class="page-head">
          <div>
            <h1>Overview</h1>
            <p class="page-sub"><strong>Home &amp; Family</strong> · IDR · December 2026</p>
          </div>
        </div>

        <div class="readonly-banner">
          ${icon('lock', 'sm')}
          <span><strong>Viewer access</strong>You can read this space. Ask the owner if you need to record or change entries.</span>
        </div>

        <div class="stack">
          ${netWorthPanel({
            net: 'Rp 51,250,000.00',
            accounts: 'Rp 6,250,000.00',
            assets: 'Rp 45,000,000.00',
            assetsShare: 87.8,
            spaceLabel: 'Home & Family',
            currency: 'IDR',
            accountCount: '2 active accounts',
            assetCount: '1 purchase',
            compact: true,
          })}

          ${monthPanel({
            income: '+Rp 6,000,000.00',
            expenses: '−Rp 4,510,000.00',
            net: '+Rp 1,490,000.00',
            rate: '24.8%',
            expenseWidth: 75.2,
          })}

          <section class="panel" aria-label="Recent activity">
            <div class="panel-head">
              <h2 class="panel-title">Recent activity</h2>
              <span class="chip chip-outline">Read only</span>
            </div>
            <ul class="plain-list">
              ${txRow({
                glyphHtml: catGlyph('basket', 'sm'),
                title: 'Pasar Minggu run',
                meta: 'Groceries · Household Cash',
                amount: '−Rp 185,000.00',
                amountClass: 'expense-text',
                date: 'Dec 27',
              })}
              ${txRow({
                glyphHtml: catGlyph('utensils', 'sm'),
                title: 'Family dinner out',
                meta: 'Dining · BCA Household',
                amount: '−Rp 420,000.00',
                amountClass: 'expense-text',
                date: 'Dec 26',
              })}
            </ul>
          </section>
        </div>`,
    })

  /* ------------------------------------------------------------------ */
  /* Screen registry                                                     */
  /* ------------------------------------------------------------------ */

  const screens = [
    {
      id: 'signin',
      group: 'Entry',
      name: 'Sign in',
      short: 'Sign in',
      desc: 'Paper-ledger sign-in with the Orrery mark, a compact Sign in / Create account switch, and a calm privacy note. No email field, no recovery promise the API cannot keep yet.',
      indicator: 'dark',
      tips: ['Tap Sign in to enter the sample Personal space', 'The segmented control switches to Create account in the real app'],
      render: signinScreen,
    },
    {
      id: 'onboarding',
      group: 'Entry',
      name: 'Onboarding',
      short: 'Onboarding',
      desc: 'Default-space setup asks only for base currency and timezone, pre-filled from the device, and explains that seeded categories are ready.',
      indicator: 'dark',
      tips: ['Tap Finish setup to land on Overview'],
      render: onboardingScreen,
    },
    {
      id: 'overview',
      group: 'Core ledger',
      name: 'Overview',
      short: 'Overview',
      desc: 'The monthly check-in. Net worth lives in a carbon statement panel with the orrery dial; month summary, recent activity, and assets at purchase cost follow on paper.',
      indicator: 'light',
      tips: [
        'Tap the space chip to open the space switcher',
        'Tap the white + in the header to add a transaction',
        'Tap the first activity row to open transaction detail',
        'Scroll for the assets-at-cost panel',
      ],
      render: () => appShell({ active: 'overview', content: overviewContent() }),
    },
    {
      id: 'addtransaction',
      group: 'Core ledger',
      name: 'Add transaction',
      short: 'Add transaction',
      desc: 'Full-screen modal for fast capture. Expense, Income, and Transfer share one form; labels follow the type and the amount field uses Spectral with a currency chip.',
      indicator: 'dark',
      tips: ['Tap Save expense to return to Overview', 'Tap the close button to dismiss'],
      render: addTransactionScreen,
    },
    {
      id: 'transactions',
      group: 'Core ledger',
      name: 'Transactions',
      short: 'Activity',
      desc: 'Activity tab: carbon cash-flow summary, search, filter sheet trigger, type chips, and day-grouped ledger rows. Income is green, expenses red, transfers blue — always with a sign or label.',
      indicator: 'light',
      tips: ['Tap the first row to open transaction detail', 'Tap the header + to add another entry'],
      render: () => appShell({ active: 'transactions', content: transactionsContent() }),
    },
    {
      id: 'transactiondetail',
      group: 'Core ledger',
      name: 'Transaction detail',
      short: 'Detail',
      desc: 'One transaction in full: category glyph, signed figure, account and date details, a plain-language balance impact note, and edit/delete actions.',
      indicator: 'light',
      tips: ['Tap Edit transaction to open the editor', 'Use the back arrow to return to the list'],
      render: transactionDetailScreen,
    },
    {
      id: 'accounts',
      group: 'Core ledger',
      name: 'Accounts',
      short: 'Accounts',
      desc: 'Account total includes archived accounts. Active accounts show derived balances; credit cards carry a Card flag and a negative balance owed.',
      indicator: 'light',
      tips: ['Scroll to see the archived account', 'Add account is a secondary paper action, not a second white signal'],
      render: accountsScreen,
    },
    {
      id: 'assets',
      group: 'Core ledger',
      name: 'Assets',
      short: 'Assets',
      desc: 'Assets are always shown at purchase cost with a gold "At cost" stamp, a four-class allocation bar, and purchase lots with quantity, funding account, and date.',
      indicator: 'light',
      tips: ['Tap Record a purchase to open the asset form', 'Prices are labelled purchase price, never market value'],
      render: assetsScreen,
    },
    {
      id: 'addasset',
      group: 'Core ledger',
      name: 'Asset purchase',
      short: 'Add purchase',
      desc: 'Asset purchase modal: name, seven-class picker with ink glyphs, purchase price, date, optional quantity/unit, funding account with a debit preview, and note.',
      indicator: 'dark',
      tips: ['Tap Save purchase to return to Assets', 'The helper states the funding account is debited and it is not an expense'],
      render: addAssetScreen,
    },
    {
      id: 'categories',
      group: 'Core ledger',
      name: 'Categories',
      short: 'Categories',
      desc: 'Category management with Expense / Income switch, default vs custom chips, archived state, and a note explaining the reassignment rule before deleting a custom category in use.',
      indicator: 'light',
      tips: ['Scroll through the list and archived custom category', 'Back returns to More'],
      render: categoriesScreen,
    },
    {
      id: 'spaceswitcher',
      group: 'Spaces & account',
      name: 'Space switcher',
      short: 'Space switcher',
      desc: 'A bottom sheet over the current overview. Spaces share one ink initials tile and show currency, role, and member count — no per-space colors.',
      indicator: 'dark',
      tips: ['Tap Space settings & members to open space settings', 'Tap the scrim or close button to dismiss', 'Tap the active Personal row to close the sheet'],
      render: spaceswitcherScreen,
    },
    {
      id: 'spacesettings',
      group: 'Spaces & account',
      name: 'Space settings',
      short: 'Space settings',
      desc: 'Owner view of Home & Family: settings, locked base currency, members with roles, pending invitation, invite-by-username card, and owner-only delete action.',
      indicator: 'light',
      tips: ['Scroll to see the invite form and delete space', 'Back returns to the previous screen'],
      render: spacesettingsScreen,
    },
    {
      id: 'more',
      group: 'Spaces & account',
      name: 'More',
      short: 'More',
      desc: 'The More tab connects Categories, Space settings, inbox, account settings, password change, and sign out, with a plain privacy note.',
      indicator: 'light',
      tips: ['Tap Categories or Space settings to open those screens', 'Tap Sign out to return to Sign in'],
      render: moreScreen,
    },
    {
      id: 'empty',
      group: 'Edge states',
      name: 'Empty space',
      short: 'Empty space',
      desc: 'A new space shows an honest carbon hero with one white action and three numbered steps. No fake zeros and no second primary action in the header.',
      indicator: 'light',
      tips: ['This is the first-run view for a newly created space'],
      render: emptyScreen,
    },
    {
      id: 'offline',
      group: 'Edge states',
      name: 'Offline',
      short: 'Offline',
      desc: 'When the API is unreachable the app shell stays usable, stale balances are hidden, and a single retry action explains that nothing was changed.',
      indicator: 'light',
      tips: ['Offline reads and writes are intentionally not supported in M7'],
      render: offlineScreen,
    },
    {
      id: 'viewer',
      group: 'Edge states',
      name: 'Viewer access',
      short: 'Viewer',
      desc: 'Read-only member view: quick-add is removed, a banner explains why, and every figure remains readable. Role is enforced by the API; the UI only reflects it.',
      indicator: 'light',
      tips: ['No mutation controls are offered; the banner carries the explanation'],
      render: viewerScreen,
    },
  ]

  const screenById = (id) => screens.find((screen) => screen.id === id)
  const numOf = (id) => String(screens.findIndex((screen) => screen.id === id) + 1).padStart(2, '0')

  /* ------------------------------------------------------------------ */
  /* Showcase wiring                                                     */
  /* ------------------------------------------------------------------ */

  const galleryEl = document.getElementById('gallery')
  const prototypeEl = document.getElementById('prototype')
  const protoScreenEl = document.getElementById('prototype-screen')
  const screenIndexEl = document.getElementById('screen-index')
  const modeGalleryBtn = document.getElementById('mode-gallery')
  const modePrototypeBtn = document.getElementById('mode-prototype')
  const stageTitleEl = document.getElementById('stage-title')
  const stageSubEl = document.getElementById('stage-sub')
  const protoNameEl = document.getElementById('proto-name')
  const protoDescEl = document.getElementById('proto-desc')
  const protoTipsEl = document.getElementById('proto-tips')
  const protoCountEl = document.getElementById('proto-count')

  const FALLBACK_BACK = {
    signin: 'signin',
    onboarding: 'signin',
    overview: 'overview',
    addtransaction: 'overview',
    transactions: 'overview',
    transactiondetail: 'transactions',
    accounts: 'overview',
    assets: 'overview',
    addasset: 'assets',
    categories: 'more',
    spaceswitcher: 'overview',
    spacesettings: 'more',
    more: 'overview',
    empty: 'overview',
    offline: 'overview',
    viewer: 'overview',
  }

  let mode = 'gallery'
  let current = 'signin'
  let stack = ['signin']

  function renderGallery() {
    galleryEl.innerHTML = screens
      .map(
        (screen) => `
        <article class="shot" id="card-${screen.id}">
          <header class="shot-head">
            <span class="shot-num">${numOf(screen.id)}</span>
            <div>
              <h3>${screen.name}</h3>
              <p>${screen.desc}</p>
            </div>
          </header>
          <div class="phone">
            <div class="screen">
              ${screen.render()}
              ${homeIndicator(screen.indicator)}
            </div>
          </div>
        </article>`,
      )
      .join('')
  }

  function renderIndex() {
    let lastGroup = ''
    const parts = []
    screens.forEach((screen, index) => {
      if (screen.group !== lastGroup) {
        lastGroup = screen.group
        parts.push(`<p class="index-group">${screen.group}</p>`)
      }
      parts.push(`
        <button type="button" class="screen-link" data-screen-link="${screen.id}">
          <span class="num">${String(index + 1).padStart(2, '0')}</span>
          <span>${screen.short || screen.name}</span>
        </button>`)
    })
    screenIndexEl.innerHTML = parts.join('')
  }

  function setRailActive(id) {
    document.querySelectorAll('.screen-link').forEach((link) => {
      link.classList.toggle('active', link.dataset.screenLink === id)
    })
  }

  function renderPrototype() {
    const screen = screenById(current) || screens[0]
    protoScreenEl.innerHTML = `${screen.render()}${homeIndicator(screen.indicator)}`
    protoNameEl.textContent = screen.name
    protoDescEl.textContent = screen.desc
    protoTipsEl.innerHTML = (screen.tips || [])
      .map((tip) => `<li>${icon('check', 'xs')}<span>${tip}</span></li>`)
      .join('')
    protoCountEl.textContent = `${numOf(screen.id)} / ${String(screens.length).padStart(2, '0')}`
    setRailActive(screen.id)
  }

  function go(id, { replace = false } = {}) {
    if (!screenById(id)) return
    if (id === current) {
      renderPrototype()
      return
    }
    if (replace) {
      stack[stack.length - 1] = id
    } else {
      stack.push(id)
    }
    current = id
    renderPrototype()
  }

  function goBack() {
    if (stack.length > 1) {
      stack.pop()
      current = stack[stack.length - 1]
    } else {
      const fallback = FALLBACK_BACK[current] || 'overview'
      current = fallback
      stack = [fallback]
    }
    renderPrototype()
  }

  function setMode(nextMode) {
    mode = nextMode
    const isPrototype = mode === 'prototype'
    galleryEl.hidden = isPrototype
    prototypeEl.hidden = !isPrototype
    modeGalleryBtn.classList.toggle('active', !isPrototype)
    modeGalleryBtn.setAttribute('aria-selected', String(!isPrototype))
    modePrototypeBtn.classList.toggle('active', isPrototype)
    modePrototypeBtn.setAttribute('aria-selected', String(isPrototype))
    if (isPrototype) {
      stageTitleEl.textContent = 'Tap-through prototype'
      stageSubEl.textContent =
        'A single 390 × 844 phone. Use the tabs, header actions, rows, sheets, and back buttons to move between the mock screens.'
      renderPrototype()
    } else {
      stageTitleEl.textContent = 'All screens'
      stageSubEl.textContent =
        'Review the set at 390 × 844 pt. Switch to Prototype to tap through tabs, quick add, rows, sheets, and settings.'
      setRailActive('')
    }
  }

  renderGallery()
  renderIndex()

  screenIndexEl.addEventListener('click', (event) => {
    const link = event.target.closest('[data-screen-link]')
    if (!link) return
    const id = link.dataset.screenLink
    if (mode === 'prototype') {
      go(id)
    } else {
      setRailActive(id)
      const card = document.getElementById(`card-${id}`)
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      card?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    }
  })

  modeGalleryBtn.addEventListener('click', () => setMode('gallery'))
  modePrototypeBtn.addEventListener('click', () => setMode('prototype'))

  protoScreenEl.addEventListener('click', (event) => {
    const backEl = event.target.closest('[data-back]')
    if (backEl && protoScreenEl.contains(backEl)) {
      event.preventDefault()
      goBack()
      return
    }
    const gotoEl = event.target.closest('[data-goto]')
    if (gotoEl && protoScreenEl.contains(gotoEl)) {
      event.preventDefault()
      go(gotoEl.dataset.goto, { replace: gotoEl.hasAttribute('data-replace') })
    }
  })

  document.getElementById('proto-prev').addEventListener('click', () => {
    const index = screens.findIndex((screen) => screen.id === current)
    const prev = screens[(index - 1 + screens.length) % screens.length]
    go(prev.id, { replace: true })
  })

  document.getElementById('proto-next').addEventListener('click', () => {
    const index = screens.findIndex((screen) => screen.id === current)
    const next = screens[(index + 1) % screens.length]
    go(next.id, { replace: true })
  })

  const params = new URLSearchParams(window.location.search)
  const requestedScreen = params.get('screen')
  if (requestedScreen && screenById(requestedScreen)) {
    current = requestedScreen
    stack = [requestedScreen]
  }
  if (params.get('mode') === 'prototype') {
    setMode('prototype')
  }
})()
