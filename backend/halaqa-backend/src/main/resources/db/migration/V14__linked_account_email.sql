-- The connected-accounts list shows which Google address is linked.
ALTER TABLE linked_accounts ADD COLUMN email VARCHAR(254);
