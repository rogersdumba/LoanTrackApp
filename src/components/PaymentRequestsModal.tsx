import React, { useState } from 'react';
import { supabase, Payment, Loan, User } from '../lib/supabase';
import { X, CheckCircle, XCircle } from 'lucide-react';
import { sendNotification } from '../lib/onesignal';
import { formatCurrency } from '../lib/utils';

interface PaymentRequestsModalProps {
  payments: (Payment & { loan: Loan & { borrower: User } })[];
  onClose: () => void;
  onSuccess: () => void;
}

export const PaymentRequestsModal: React.FC<PaymentRequestsModalProps> = ({
  payments,
  onClose,
  onSuccess,
}) => {
  const [processing, setProcessing] = useState<string | null>(null);

  const handleApprove = async (payment: Payment & { loan: Loan & { borrower: User } }) => {
    setProcessing(payment.id);
    try {
      const newBalance = parseFloat(payment.loan.remaining_balance.toString()) - parseFloat(payment.amount.toString());

      const { error: paymentError } = await supabase
        .from('payments')
        .update({ status: 'approved' })
        .eq('id', payment.id);

      if (paymentError) throw paymentError;

      const { error: loanError } = await supabase
        .from('loans')
        .update({ remaining_balance: Math.max(0, newBalance) })
        .eq('id', payment.loan_id);

      if (loanError) throw loanError;

      // Notify borrower (Push)
      sendNotification(
        payment.loan.borrower_id,
        `Your payment of ${formatCurrency(payment.amount, payment.loan?.currency)} has been approved.`,
        "Payment Approved",
        "payment_alerts"
      );

      // Notify borrower (In-app)
      await supabase.from('notifications').insert({
        user_id: payment.loan.borrower_id,
        type: 'payment_approved',
        title: 'Payment Approved',
        message: `Your payment of ${formatCurrency(payment.amount, payment.loan?.currency)} has been approved.`
      });

      onSuccess();
    } catch (error) {
      console.error('Error approving payment:', error);
      alert('Failed to approve payment');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (payment: Payment & { loan: Loan & { borrower: User } }) => {
    setProcessing(payment.id);
    try {
      const { error } = await supabase
        .from('payments')
        .update({ status: 'rejected' })
        .eq('id', payment.id);

      if (error) throw error;

      // Notify borrower (Push)
      sendNotification(
        payment.loan.borrower_id,
        `Your payment of ${formatCurrency(payment.amount, payment.loan?.currency)} has been rejected. Please contact the lender.`,
        "Payment Rejected",
        "payment_alerts"
      );

      // Notify borrower (In-app)
      await supabase.from('notifications').insert({
        user_id: payment.loan.borrower_id,
        type: 'payment_rejected',
        title: 'Payment Rejected',
        message: `Your payment of ${formatCurrency(payment.amount, payment.loan?.currency)} has been rejected.`
      });

      onSuccess();
    } catch (error) {
      console.error('Error rejecting payment:', error);
      alert('Failed to reject payment');
    } finally {
      setProcessing(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-800">Pending Payment Requests</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-6">
          <div className="space-y-4">
            {payments.map((payment) => (
              <div
                key={payment.id}
                className="bg-gray-50 rounded-lg p-4 border border-gray-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="font-semibold text-gray-900">
                        {payment.loan.borrower.name}
                      </h3>
                      <span className="text-sm text-gray-500">
                        ({payment.loan.borrower.email})
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div>
                        <span className="text-gray-600">Payment Amount:</span>
                        <span className="ml-2 font-medium text-emerald-600">
                          {formatCurrency(parseFloat(payment.amount.toString()), payment.loan.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-600">Current Balance:</span>
                        <span className="ml-2 font-medium text-gray-900">
                          {formatCurrency(parseFloat(payment.loan.remaining_balance.toString()), payment.loan.currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-600">Submitted:</span>
                        <span className="ml-2 text-gray-700">
                          {new Date(payment.payment_date).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-600">New Balance:</span>
                        <span className="ml-2 font-medium text-cyan-600">
                          {formatCurrency(Math.max(0, parseFloat(payment.loan.remaining_balance.toString()) - parseFloat(payment.amount.toString())), payment.loan.currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleApprove(payment)}
                      disabled={processing === payment.id}
                      className="flex items-center gap-2 px-6 py-2.5 bg-emerald-500 text-white rounded-xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Approve
                    </button>
                    <button
                      onClick={() => handleReject(payment)}
                      disabled={processing === payment.id}
                      className="flex items-center gap-2 px-6 py-2.5 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 transition-all shadow-lg shadow-rose-100 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                    >
                      <XCircle className="w-4 h-4" />
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 border-t border-gray-200">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
