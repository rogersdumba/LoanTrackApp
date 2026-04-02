import React, { useState } from 'react';
import { supabase, Loan } from '../lib/supabase';
import { X } from 'lucide-react';
import { sendNotification } from '../lib/onesignal';
import { formatCurrency } from '../lib/utils';

interface SubmitPaymentModalProps {
  loan: Loan;
  onClose: () => void;
  onSuccess: () => void;
}

export const SubmitPaymentModal: React.FC<SubmitPaymentModalProps> = ({ loan, onClose, onSuccess }) => {
  const [amount, setAmount] = useState(loan.payment_amount.toString());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const paymentAmount = parseFloat(amount);

      if (paymentAmount <= 0) {
        throw new Error('Payment amount must be greater than zero');
      }

      if (paymentAmount > parseFloat(loan.remaining_balance.toString())) {
        throw new Error('Payment amount cannot exceed remaining balance');
      }

      const { error } = await supabase.from('payments').insert({
        loan_id: loan.id,
        amount: paymentAmount,
        status: 'pending',
      });

      if (error) throw error;

      // Notify owner (Push)
      sendNotification(
        loan.owner_id,
        `A new payment of ${formatCurrency(paymentAmount, loan.currency)} has been submitted for your loan.`,
        "Payment Submitted",
        "payment_alerts"
      );

      // Notify owner (In-app)
      await supabase.from('notifications').insert({
        user_id: loan.owner_id,
        type: 'payment_submitted',
        title: 'Payment Received',
        message: `A borrower has submitted a payment of ${formatCurrency(paymentAmount, loan.currency)} for approval.`
      });

      onSuccess();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-800">Submit Payment</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="bg-gray-50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Total Loan Amount:</span>
              <span className="font-semibold text-gray-800">
                {formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Remaining Balance:</span>
              <span className="font-semibold text-cyan-600">
                {formatCurrency(parseFloat(loan.remaining_balance.toString()), loan.currency)}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Suggested Payment:</span>
              <span className="font-semibold text-emerald-600">
                {formatCurrency(parseFloat(loan.payment_amount.toString()), loan.currency)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Payment Amount
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={parseFloat(loan.remaining_balance.toString())}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none"
              required
            />
            <p className="mt-1 text-sm text-gray-500">
              Enter the amount you want to pay (max: {formatCurrency(parseFloat(loan.remaining_balance.toString()), loan.currency)})
            </p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
            Your payment will be submitted for approval by the lender. You'll be notified once it's reviewed.
          </div>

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
              {loading ? 'Submitting...' : 'Submit Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
