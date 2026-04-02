-- Backfill notifications for existing connections
-- For borrowers
INSERT INTO notifications (user_id, type, title, message, created_at)
SELECT 
  borrower_id, 
  'connection_established', 
  'Successfully Connected', 
  'You are connected to a lender.', 
  created_at
FROM connections
ON CONFLICT DO NOTHING;

-- For lenders
INSERT INTO notifications (user_id, type, title, message, created_at)
SELECT 
  lender_id, 
  'connection_established', 
  'New Connection', 
  'A borrower has connected to your account.', 
  created_at
FROM connections
ON CONFLICT DO NOTHING;

-- Backfill notifications for existing loans
-- For borrowers
INSERT INTO notifications (user_id, type, title, message, created_at)
SELECT 
  borrower_id, 
  'loan_created', 
  'New Loan Assigned', 
  format('A new loan of %s has been assigned to you.', total_amount), 
  created_at
FROM loans
ON CONFLICT DO NOTHING;
