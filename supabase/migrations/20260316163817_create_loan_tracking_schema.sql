/*
  # LoanTrack Application Database Schema

  ## Overview
  This migration creates the complete database schema for the LoanTrack application,
  a system for tracking loans and payments between owners (lenders) and borrowers.

  ## New Tables

  ### 1. users
  Extends Supabase auth.users with additional profile information
  - `id` (uuid, references auth.users): User identifier
  - `name` (text): Full name of the user
  - `email` (text): User email address
  - `role` (text): User role - either 'owner' or 'borrower'
  - `created_at` (timestamptz): Account creation timestamp

  ### 2. loans
  Tracks all loan records created by owners
  - `id` (uuid, primary key): Unique loan identifier
  - `borrower_id` (uuid, references users): The borrower receiving the loan
  - `owner_id` (uuid, references users): The owner creating the loan
  - `total_amount` (decimal): Total loan amount
  - `payment_frequency` (text): Payment schedule - 'daily', 'weekly', or 'monthly'
  - `payment_amount` (decimal): Amount to be paid per period
  - `remaining_balance` (decimal): Current outstanding balance
  - `start_date` (date): Loan start date
  - `created_at` (timestamptz): Record creation timestamp

  ### 3. payments
  Records all payment transactions
  - `id` (uuid, primary key): Unique payment identifier
  - `loan_id` (uuid, references loans): Associated loan
  - `amount` (decimal): Payment amount
  - `payment_date` (timestamptz): Date of payment submission
  - `status` (text): Payment status - 'pending', 'approved', or 'rejected'
  - `created_at` (timestamptz): Record creation timestamp

  ## Security

  ### Row Level Security (RLS)
  All tables have RLS enabled with the following policies:

  #### users table
  - Users can view their own profile
  - Owners can view all users
  - Users can update their own profile
  - Users can insert their own profile (for signup)

  #### loans table
  - Borrowers can view loans where they are the borrower
  - Owners can view all loans they created
  - Only owners can create loans
  - Only owners can update loans they created

  #### payments table
  - Borrowers can view payments for their loans
  - Owners can view payments for loans they created
  - Borrowers can create payment submissions
  - Only owners can update payment status (approve/reject)

  ## Notes
  - All monetary amounts use DECIMAL type for precision
  - Timestamps use timestamptz for timezone awareness
  - Foreign key constraints ensure data integrity
  - RLS policies enforce role-based access control
*/

-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  role text NOT NULL CHECK (role IN ('owner', 'borrower')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Users policies
CREATE POLICY "Users can view own profile"
  ON users FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Owners can view all users"
  ON users FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'owner'
    )
  );

CREATE POLICY "Users can update own profile"
  ON users FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON users FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- Create loans table
CREATE TABLE IF NOT EXISTS loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  borrower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_amount decimal(12, 2) NOT NULL CHECK (total_amount > 0),
  payment_frequency text NOT NULL CHECK (payment_frequency IN ('daily', 'weekly', 'monthly')),
  payment_amount decimal(12, 2) NOT NULL CHECK (payment_amount > 0),
  remaining_balance decimal(12, 2) NOT NULL DEFAULT 0,
  start_date date NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE loans ENABLE ROW LEVEL SECURITY;

-- Loans policies
CREATE POLICY "Borrowers can view own loans"
  ON loans FOR SELECT
  TO authenticated
  USING (borrower_id = auth.uid());

CREATE POLICY "Owners can view loans they created"
  ON loans FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

CREATE POLICY "Owners can create loans"
  ON loans FOR INSERT
  TO authenticated
  WITH CHECK (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'owner'
    )
  );

CREATE POLICY "Owners can update own loans"
  ON loans FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Create payments table
CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  amount decimal(12, 2) NOT NULL CHECK (amount > 0),
  payment_date timestamptz DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at timestamptz DEFAULT now()
);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

-- Payments policies
CREATE POLICY "Borrowers can view payments for own loans"
  ON payments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM loans
      WHERE loans.id = payments.loan_id
      AND loans.borrower_id = auth.uid()
    )
  );

CREATE POLICY "Owners can view payments for their loans"
  ON payments FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM loans
      WHERE loans.id = payments.loan_id
      AND loans.owner_id = auth.uid()
    )
  );

CREATE POLICY "Borrowers can create payments"
  ON payments FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM loans
      WHERE loans.id = payments.loan_id
      AND loans.borrower_id = auth.uid()
    )
  );

CREATE POLICY "Owners can update payment status"
  ON payments FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM loans
      WHERE loans.id = payments.loan_id
      AND loans.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM loans
      WHERE loans.id = payments.loan_id
      AND loans.owner_id = auth.uid()
    )
  );