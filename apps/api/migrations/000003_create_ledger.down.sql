-- 000003_create_ledger.down.sql

DROP VIEW IF EXISTS account_balances;
DROP TABLE IF EXISTS idempotency_records;
DROP TABLE IF EXISTS assets;
DROP TABLE IF EXISTS transactions;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS accounts;
