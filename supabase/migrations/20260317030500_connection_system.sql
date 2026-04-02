-- Add lender_code to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS lender_code text UNIQUE;

-- Create connections table
CREATE TABLE IF NOT EXISTS connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lender_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  borrower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  UNIQUE(lender_id, borrower_id)
);

-- Enable RLS
ALTER TABLE connections ENABLE ROW LEVEL SECURITY;

-- Connections policies
CREATE POLICY "Users can view their own connections"
  ON connections FOR SELECT
  TO authenticated
  USING (auth.uid() = lender_id OR auth.uid() = borrower_id);

CREATE POLICY "Borrowers can create connections"
  ON connections FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = borrower_id AND
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = connections.lender_id
      AND users.role = 'owner'
    )
  );

-- Update users policies to allow lenders to see connected borrowers
DROP POLICY IF EXISTS "Owners can view all users" ON users;
CREATE POLICY "Lenders can view connected borrowers"
  ON users FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users self
      WHERE self.id = auth.uid()
      AND self.role = 'owner'
    ) AND (
      EXISTS (
        SELECT 1 FROM connections
        WHERE connections.lender_id = auth.uid()
        AND connections.borrower_id = users.id
      ) OR users.id = auth.uid()
    )
  );
