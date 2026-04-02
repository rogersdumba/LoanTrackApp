import React, { useState, useEffect } from 'react';
import { supabase, User } from '../lib/supabase';
import { X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { sendNotification } from '../lib/onesignal';

interface CreateLoanModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export const CreateLoanModal: React.FC<CreateLoanModalProps> = ({ onClose, onSuccess }) => {
  const { user } = useAuth();
  const [borrowers, setBorrowers] = useState<User[]>([]);
  const [formData, setFormData] = useState({
    borrower_id: '',
    total_amount: '',
    payment_frequency: 'weekly' as 'daily' | 'weekly' | 'monthly',
    payment_amount: '',
    currency: 'UGX',
    start_date: new Date().toISOString().split('T')[0],
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadBorrowers();
  }, []);

  const loadBorrowers = async () => {
    try {
      // Fetch only connected borrowers
      const { data: connections, error: connError } = await supabase
        .from('connections')
        .select(`
          borrower:users!connections_borrower_id_fkey(*)
        `)
        .eq('lender_id', user?.id);

      if (connError) throw connError;
      
      const connectedBorrowers = connections?.map(c => c.borrower as unknown as User).filter(Boolean) || [];
      setBorrowers(connectedBorrowers);
    } catch (error) {
      console.error('Error loading borrowers:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const totalAmount = parseFloat(formData.total_amount);
      const paymentAmount = parseFloat(formData.payment_amount);

      const minAmount = formData.currency === 'UGX' ? 50000 : 50;

      if (totalAmount < minAmount) {
        throw new Error(`Minimum loan amount is ${minAmount} ${formData.currency}`);
      }
      
      if (paymentAmount <= 0) {
        throw new Error('Payment amount must be greater than zero');
      }

      if (paymentAmount > totalAmount) {
        throw new Error('Payment amount cannot exceed total loan amount');
      }

      const { error } = await supabase.from('loans').insert({
        owner_id: user?.id,
        borrower_id: formData.borrower_id,
        total_amount: totalAmount,
        payment_frequency: formData.payment_frequency,
        payment_amount: paymentAmount,
        remaining_balance: totalAmount,
        currency: formData.currency,
        start_date: formData.start_date,
      });

      if (error) throw error;
      
      // Notify borrower (Push)
      const borrower = borrowers.find(b => b.id === formData.borrower_id);
      if (borrower) {
        sendNotification(
          borrower.id,
          `Hi ${borrower.name}, a new loan of ${totalAmount} ${formData.currency} has been created for you by ${user?.name}.`,
          "New Loan Created"
        );

        // Notify borrower (In-app)
        await supabase.from('notifications').insert({
          user_id: borrower.id,
          type: 'loan_created',
          title: 'New Loan Assigned',
          message: `A new loan of ${totalAmount.toLocaleString()} ${formData.currency} has been assigned to you by ${user?.name}.`
        });
      }

      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create loan');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-800">Create New Loan</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Select Borrower
            </label>
            <select
              value={formData.borrower_id}
              onChange={(e) => setFormData({ ...formData, borrower_id: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              required
            >
              <option value="">Choose a borrower...</option>
              {borrowers.map((borrower) => (
                <option key={borrower.id} value={borrower.id}>
                  {borrower.name} ({borrower.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Currency
            </label>
            <select
              value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
            >
              <option value="UGX">UGX (Uganda Shillings)</option>
              <option value="USD">USD (US Dollars)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Total Loan Amount
            </label>
            <input
              type="number"
              step="1"
              min={formData.currency === 'UGX' ? "50000" : "50"}
              value={formData.total_amount}
              onChange={(e) => setFormData({ ...formData, total_amount: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Payment Frequency
            </label>
            <select
              value={formData.payment_frequency}
              onChange={(e) => setFormData({ ...formData, payment_frequency: e.target.value as 'daily' | 'weekly' | 'monthly' })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Payment Amount Per Period
            </label>
            <input
              type="number"
              step="1"
              min="1"
              value={formData.payment_amount}
              onChange={(e) => setFormData({ ...formData, payment_amount: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={formData.start_date}
              onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              required
            />
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white rounded-lg hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Creating...' : 'Create Loan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
