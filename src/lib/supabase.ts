import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'borrower';
  avatar_url?: string;
  lender_code?: string;
  notification_settings?: {
    payment_alerts: boolean;
    borrower_alerts: boolean;
    due_date_alerts: boolean;
    system_alerts: boolean;
  };
  created_at: string;
};


export type Loan = {
  id: string;
  borrower_id: string;
  owner_id: string;
  total_amount: number;
  payment_frequency: 'daily' | 'weekly' | 'monthly';
  payment_amount: number;
  remaining_balance: number;
  currency: string;
  start_date: string;
  created_at: string;
};

export type Payment = {
  id: string;
  loan_id: string;
  amount: number;
  payment_date: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
};
