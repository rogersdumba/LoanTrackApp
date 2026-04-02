/*
  # Add currency to loans

  1. Changes
    - Add `currency` column to `loans` table (default 'UGX')
*/

ALTER TABLE loans ADD COLUMN IF NOT EXISTS currency text DEFAULT 'UGX' CHECK (currency IN ('UGX', 'USD'));
