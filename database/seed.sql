-- Campus Vault Seed Data
-- Inserts the 4 default course locations safely (idempotent)

USE campus_vault;

INSERT INTO locations (id, name) VALUES
  ('fee', 'FEE-II'),
  ('opps', 'OPPS'),
  ('dbms', 'DBMS'),
  ('dis', 'Discr')
ON DUPLICATE KEY UPDATE name = VALUES(name);
