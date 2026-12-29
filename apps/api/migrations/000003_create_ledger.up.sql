-- 000003_create_ledger.up.sql
-- Space-scoped ledger: accounts, categories, transactions, asset purchases,
-- idempotency records, and the derived account balance view.

CREATE TABLE accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    name text NOT NULL,
    type text NOT NULL,
    opening_balance_minor bigint NOT NULL DEFAULT 0,
    archived_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT accounts_space_id_id_key UNIQUE (space_id, id),
    CONSTRAINT accounts_name_check CHECK (
        char_length(name) BETWEEN 1 AND 80
        AND name = btrim(name)
    ),
    CONSTRAINT accounts_type_check CHECK (
        type IN ('cash', 'bank', 'ewallet', 'credit_card', 'other')
    ),
    CONSTRAINT accounts_opening_balance_range_check CHECK (
        opening_balance_minor BETWEEN -9000000000000000 AND 9000000000000000
    )
);

CREATE INDEX accounts_space_listing_idx
    ON accounts (space_id, (archived_at IS NOT NULL), lower(name), created_at, id);

CREATE TRIGGER accounts_set_updated_at
BEFORE UPDATE ON accounts
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE accounts IS 'Cash, bank, e-wallet, credit card, or other money sources inside a space. Current balance is derived, never stored.';

CREATE TABLE categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    name text NOT NULL,
    kind text NOT NULL,
    is_default boolean NOT NULL DEFAULT false,
    archived_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT categories_space_id_id_key UNIQUE (space_id, id),
    CONSTRAINT categories_name_check CHECK (
        char_length(name) BETWEEN 1 AND 60
        AND name = btrim(name)
    ),
    CONSTRAINT categories_kind_check CHECK (kind IN ('income', 'expense'))
);

-- Case-insensitive uniqueness across active, archived, default, and custom rows.
CREATE UNIQUE INDEX categories_space_kind_name_key
    ON categories (space_id, kind, lower(name));

CREATE INDEX categories_space_listing_idx
    ON categories (space_id, kind, (archived_at IS NOT NULL), lower(name), id);

CREATE TRIGGER categories_set_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE categories IS 'Income and expense categories. Seeded defaults have is_default = true and cannot be deleted; custom categories may be deleted after reassigning transactions.';

CREATE TABLE transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    type text NOT NULL,
    amount_minor bigint NOT NULL,
    date date NOT NULL,
    note text,
    source_account_id uuid,
    target_account_id uuid,
    category_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT transactions_amount_range_check CHECK (
        amount_minor BETWEEN 1 AND 9000000000000000
    ),
    CONSTRAINT transactions_date_range_check CHECK (date >= DATE '1900-01-01'),
    CONSTRAINT transactions_note_check CHECK (
        note IS NULL OR (char_length(note) BETWEEN 1 AND 500 AND note = btrim(note))
    ),
    CONSTRAINT transactions_shape_check CHECK (
        (
            type = 'income'
            AND source_account_id IS NULL
            AND target_account_id IS NOT NULL
            AND category_id IS NOT NULL
        )
        OR (
            type = 'expense'
            AND source_account_id IS NOT NULL
            AND target_account_id IS NULL
            AND category_id IS NOT NULL
        )
        OR (
            type = 'transfer'
            AND source_account_id IS NOT NULL
            AND target_account_id IS NOT NULL
            AND source_account_id <> target_account_id
            AND category_id IS NULL
        )
    ),

    -- Composite foreign keys keep every reference inside the transaction's space.
    -- NO ACTION (the default) lets a space delete cascade all child rows together
    -- while still rejecting deletion of an account or category that is referenced.
    CONSTRAINT transactions_source_account_fkey
        FOREIGN KEY (space_id, source_account_id) REFERENCES accounts (space_id, id),
    CONSTRAINT transactions_target_account_fkey
        FOREIGN KEY (space_id, target_account_id) REFERENCES accounts (space_id, id),
    CONSTRAINT transactions_category_fkey
        FOREIGN KEY (space_id, category_id) REFERENCES categories (space_id, id)
);

CREATE INDEX transactions_space_timeline_idx
    ON transactions (space_id, date DESC, created_at DESC, id DESC);

CREATE INDEX transactions_space_type_timeline_idx
    ON transactions (space_id, type, date DESC, created_at DESC, id DESC);

CREATE INDEX transactions_source_account_idx
    ON transactions (space_id, source_account_id, date DESC)
    WHERE source_account_id IS NOT NULL;

CREATE INDEX transactions_target_account_idx
    ON transactions (space_id, target_account_id, date DESC)
    WHERE target_account_id IS NOT NULL;

CREATE INDEX transactions_category_idx
    ON transactions (space_id, category_id, date DESC)
    WHERE category_id IS NOT NULL;

CREATE TRIGGER transactions_set_updated_at
BEFORE UPDATE ON transactions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE transactions IS 'Income, expense, and transfer entries. Shape is enforced by check constraint; same-space references by composite foreign keys.';

CREATE TABLE assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    name text NOT NULL,
    class text NOT NULL,
    purchase_price_minor bigint NOT NULL,
    purchase_date date NOT NULL,
    quantity numeric(20, 8),
    unit text,
    source_account_id uuid,
    note text,
    created_by_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT assets_name_check CHECK (
        char_length(name) BETWEEN 1 AND 100
        AND name = btrim(name)
    ),
    CONSTRAINT assets_class_check CHECK (
        class IN ('gold', 'silver', 'stocks', 'bonds', 'property', 'vehicle', 'other')
    ),
    CONSTRAINT assets_purchase_price_range_check CHECK (
        purchase_price_minor BETWEEN 0 AND 9000000000000000
    ),
    CONSTRAINT assets_purchase_date_range_check CHECK (purchase_date >= DATE '1900-01-01'),
    CONSTRAINT assets_quantity_check CHECK (quantity IS NULL OR quantity > 0),
    CONSTRAINT assets_unit_check CHECK (
        unit IS NULL OR (char_length(unit) BETWEEN 1 AND 20 AND unit = btrim(unit))
    ),
    CONSTRAINT assets_quantity_unit_check CHECK (quantity IS NULL OR unit IS NOT NULL),
    CONSTRAINT assets_note_check CHECK (
        note IS NULL OR (char_length(note) BETWEEN 1 AND 500 AND note = btrim(note))
    ),
    CONSTRAINT assets_source_account_fkey
        FOREIGN KEY (space_id, source_account_id) REFERENCES accounts (space_id, id)
);

CREATE INDEX assets_space_purchases_idx
    ON assets (space_id, purchase_date DESC, created_at DESC, id DESC);

CREATE INDEX assets_space_class_idx
    ON assets (space_id, class);

CREATE INDEX assets_source_account_idx
    ON assets (space_id, source_account_id)
    WHERE source_account_id IS NOT NULL;

CREATE TRIGGER assets_set_updated_at
BEFORE UPDATE ON assets
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE assets IS 'Purchase lots valued at purchase price. A funded purchase references the account it was paid from; there is no valuation table in the MVP.';

CREATE TABLE idempotency_records (
    space_id uuid NOT NULL REFERENCES spaces (id) ON DELETE CASCADE,
    endpoint text NOT NULL,
    key text NOT NULL,
    request_fingerprint bytea NOT NULL,
    response_status smallint NOT NULL,
    response_body jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),

    PRIMARY KEY (space_id, endpoint, key),
    CONSTRAINT idempotency_records_endpoint_check CHECK (
        char_length(endpoint) BETWEEN 1 AND 100
    ),
    CONSTRAINT idempotency_records_key_check CHECK (key ~ '^[!-~]{8,128}$'),
    CONSTRAINT idempotency_records_fingerprint_check CHECK (
        octet_length(request_fingerprint) = 32
    ),
    CONSTRAINT idempotency_records_response_status_check CHECK (
        response_status BETWEEN 200 AND 299
    ),
    CONSTRAINT idempotency_records_response_body_check CHECK (
        jsonb_typeof(response_body) = 'object'
    ),
    CONSTRAINT idempotency_records_expiry_check CHECK (expires_at > created_at)
);

CREATE INDEX idempotency_records_expires_at_idx
    ON idempotency_records (expires_at);

COMMENT ON TABLE idempotency_records IS 'Replay cache for transaction creation requests, scoped by space, endpoint, and key, retained for 24 hours.';

-- Current account balance = opening balance + income received + incoming
-- transfers - expenses paid - outgoing transfers - funded asset purchases.
CREATE VIEW account_balances AS
SELECT
    a.id AS account_id,
    a.space_id,
    a.name,
    a.type,
    a.opening_balance_minor,
    a.archived_at,
    a.created_at,
    a.updated_at,
    (
        a.opening_balance_minor
        + COALESCE((
            SELECT SUM(CASE
                WHEN t.type = 'income' AND t.target_account_id = a.id THEN t.amount_minor
                WHEN t.type = 'expense' AND t.source_account_id = a.id THEN -t.amount_minor
                WHEN t.type = 'transfer' AND t.target_account_id = a.id THEN t.amount_minor
                WHEN t.type = 'transfer' AND t.source_account_id = a.id THEN -t.amount_minor
                ELSE 0
            END)
            FROM transactions t
            WHERE t.space_id = a.space_id
              AND (t.source_account_id = a.id OR t.target_account_id = a.id)
        ), 0)
        - COALESCE((
            SELECT SUM(ast.purchase_price_minor)
            FROM assets ast
            WHERE ast.space_id = a.space_id
              AND ast.source_account_id = a.id
        ), 0)
    )::bigint AS current_balance_minor
FROM accounts a;

COMMENT ON VIEW account_balances IS 'Accounts with derived current balance in space base currency minor units.';
