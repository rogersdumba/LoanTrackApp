import React, { useState, useEffect } from 'react';
import { supabase, Loan, Payment, User } from '../lib/supabase';
import { 
  Plus, 
  Banknote, 
  Users, 
  TrendingUp, 
  Clock, 
  History as HistoryIcon,
  User as UserIcon,
  DollarSign,
  BarChart3,
  Settings as SettingsIcon,
  Bell,
  CheckCircle2 as CheckCircleIcon,
  XCircle as XCircleIcon,
  Loader2,
  Camera,
  ArrowRight
} from 'lucide-react';
import { CreateLoanModal } from './CreateLoanModal';
import { PaymentRequestsModal } from './PaymentRequestsModal';
import { Layout } from './Layout';
import { useAuth } from '../contexts/AuthContext';
import { sendNotification } from '../lib/onesignal';
import { formatCurrency } from '../lib/utils';
import { SearchResult } from '../types';

export const OwnerDashboard: React.FC<{ 
  activeView: string; 
  onViewChange: (view: string) => void; 
  searchTerm: string;
  onSearch: (term: string) => void;
}> = ({ activeView, onViewChange, searchTerm, onSearch }) => {
  const [loans, setLoans] = useState<(Loan & { borrower: User })[]>([]);
  const [pendingPayments, setPendingPayments] = useState<(Payment & { loan: Loan & { borrower: User } })[]>([]);
  const [allPayments, setAllPayments] = useState<(Payment & { loan: Loan & { borrower: User } })[]>([]);
  const [showCreateLoan, setShowCreateLoan] = useState(false);
  const [showPaymentRequests, setShowPaymentRequests] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [connectedBorrowers, setConnectedBorrowers] = useState<User[]>([]);
  const [editName, setEditName] = useState('');
  const [notificationSettings, setNotificationSettings] = useState({
    payment_alerts: true,
    borrower_alerts: true,
    due_date_alerts: true,
    system_alerts: true
  });
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const { user, updateProfile, signOut, deleteAccount } = useAuth();

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      if (user.notification_settings) {
        setNotificationSettings(user.notification_settings);
      }
    }
  }, [user]);

  useEffect(() => {
    loadLoans();
    loadPendingPayments();
    loadAllPayments();
    loadConnectedBorrowers();

    const loansSubscription = supabase
      .channel('loans_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, () => {
        loadLoans();
      })
      .subscribe();

    const paymentsSubscription = supabase
      .channel('payments_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, (payload) => {
        console.log('Payment change received:', payload);
        loadPendingPayments();
        loadAllPayments();
        loadLoans();
      })
      .subscribe((status) => {
        console.log('Payments subscription status:', status);
      });

    const connectionsSubscription = supabase
      .channel('owner_connections_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, () => {
        loadConnectedBorrowers();
      })
      .subscribe();

    return () => {
      loansSubscription.unsubscribe();
      paymentsSubscription.unsubscribe();
      connectionsSubscription.unsubscribe();
    };
  }, [user?.id]);

  const loadLoans = async () => {
    try {
      const { data, error } = await supabase
        .from('loans')
        .select(`
          *,
          borrower:users!loans_borrower_id_fkey(*)
        `)
        .eq('owner_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      // Filter out any loans where borrower might be null due to RLS if a connection was broken
      setLoans((data || []).filter(l => l.borrower));
    } catch (error) {
      console.error('Error loading loans:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadPendingPayments = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          loan:loans!inner(
            *,
            borrower:users!loans_borrower_id_fkey(*)
          )
        `)
        .eq('loans.owner_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPendingPayments(data || []);
    } catch (error) {
      console.error('Error loading pending payments:', error);
    }
  };

  const loadAllPayments = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          loan:loans!inner(
            *,
            borrower:users!loans_borrower_id_fkey(*)
          )
        `)
        .eq('loans.owner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAllPayments(data || []);
    } catch (error) {
      console.error('Error loading all payments:', error);
    }
  };

  const loadConnectedBorrowers = async () => {
    try {
      const { data: connections, error } = await supabase
        .from('connections')
        .select(`
          borrower:users!connections_borrower_id_fkey(*)
        `)
        .eq('lender_id', user?.id);

      if (error) throw error;
      const borrowers = connections?.map(c => c.borrower as unknown as User).filter(Boolean) || [];
      setConnectedBorrowers(borrowers);
    } catch (error) {
      console.error('Error loading connected borrowers:', error);
    }
  };

  const handleUpdatePaymentStatus = async (paymentId: string, loanId: string, amount: number, status: 'approved' | 'rejected') => {
    try {
      // Get loan and borrower info for notification
      const { data: payment, error: paymentFetchError } = await supabase
        .from('payments')
        .select(`
          *,
          loan:loans(
            *,
            borrower:users!loans_borrower_id_fkey(*)
          )
        `)
        .eq('id', paymentId)
        .single();

      if (paymentFetchError) throw paymentFetchError;

      const { error: paymentUpdateError } = await supabase
        .from('payments')
        .update({ status })
        .eq('id', paymentId);

      if (paymentUpdateError) throw paymentUpdateError;

      if (status === 'approved') {
        const { error: loanUpdateError } = await supabase
          .from('loans')
          .update({ remaining_balance: payment.loan.remaining_balance - amount })
          .eq('id', loanId);

        if (loanUpdateError) throw loanUpdateError;
      }

      // Notify borrower
      if (payment.loan?.borrower_id) {
        const message = status === 'approved' 
          ? `Your payment of ${formatCurrency(amount, payment.loan?.currency)} has been approved.` 
          : `Your payment of ${formatCurrency(amount, payment.loan?.currency)} has been rejected. Please contact the lender.`;
        
        // Notify Borrower (Push)
        sendNotification(
          payment.loan.borrower_id,
          message,
          status === 'approved' ? "Payment Approved" : "Payment Rejected",
          "payment_alerts"
        );

        // Notify Borrower (In-app)
        await supabase.from('notifications').insert({
          user_id: payment.loan.borrower_id,
          type: status === 'approved' ? 'payment_approved' : 'payment_rejected',
          title: status === 'approved' ? 'Payment Approved' : 'Payment Rejected',
          message: message
        });
      }

      loadPendingPayments();
      loadAllPayments();
      loadLoans();
    } catch (error) {
      console.error('Error updating payment status:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <span className="bg-emerald-100 text-emerald-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">Paid</span>;
      case 'rejected':
        return <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">Rejected</span>;
      case 'pending':
        return <span className="bg-amber-100 text-amber-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">Pending</span>;
      default:
        return <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-[10px] font-black uppercase">{status}</span>;
    }
  };

  const filteredLoans = loans.filter((loan) => {
    let searchStr = searchTerm.toLowerCase();
    
    // Quick currency symbol mapping
    if (searchStr.includes('$')) searchStr = searchStr.replace('$', 'usd');
    if (searchStr.includes('ush')) searchStr = searchStr.replace('ush', 'ugx');
    
    const status = parseFloat(loan.remaining_balance.toString()) === 0 ? 'paid' : 'active';
    return (
      loan.borrower.name.toLowerCase().includes(searchStr) ||
      loan.borrower.email.toLowerCase().includes(searchStr) ||
      loan.currency.toLowerCase().includes(searchStr) ||
      loan.payment_frequency.toLowerCase().includes(searchStr) ||
      status.includes(searchStr) ||
      loan.total_amount.toString().includes(searchStr) ||
      loan.remaining_balance.toString().includes(searchStr)
    );
  });

  const totalLoaned = filteredLoans.reduce((sum, loan) => sum + parseFloat(loan.total_amount.toString()), 0);
  const totalOutstanding = filteredLoans.reduce((sum, loan) => sum + parseFloat(loan.remaining_balance.toString()), 0);
  const totalCollected = totalLoaned - totalOutstanding;
  
  // Detect if filtered results share the same currency
  const activeCurrencies = Array.from(new Set(filteredLoans.map(l => l.currency)));
  const displayCurrency = activeCurrencies.length === 1 ? activeCurrencies[0] : undefined;

  const uniqueBorrowers = Array.from(new Set(loans.map(l => l.borrower.id)))
    .map(id => loans.find(l => l.borrower.id === id)?.borrower)
    .filter(Boolean) as User[];

  const filteredBorrowers = connectedBorrowers.filter((borrower) => {
    const searchStr = searchTerm.toLowerCase();
    const borrowerLoans = loans.filter(l => l.borrower_id === borrower.id);
    const hasActiveLoan = borrowerLoans.some(l => parseFloat(l.remaining_balance.toString()) > 0);
    const status = borrowerLoans.length === 0 ? 'connected' : (hasActiveLoan ? 'active' : 'paid');
    
    return (
      borrower.name.toLowerCase().includes(searchStr) ||
      borrower.email.toLowerCase().includes(searchStr) ||
      status.includes(searchStr)
    );
  });

  // Compute dropdown results
  const searchResults: SearchResult[] = [];
  if (searchTerm.trim()) {
    // Add matching borrowers
    filteredBorrowers.slice(0, 5).forEach(b => {
      searchResults.push({
        id: b.id,
        title: b.name,
        subtitle: b.email,
        type: 'borrower',
        metadata: { onClick: () => onViewChange('borrowers') }
      });
    });

    // Add matching loans
    filteredLoans.slice(0, 5).forEach(l => {
      searchResults.push({
        id: l.id,
        title: `Loan: ${formatCurrency(parseFloat(l.total_amount.toString()), l.currency)}`,
        subtitle: `Borrower: ${l.borrower.name} • Balance: ${formatCurrency(parseFloat(l.remaining_balance.toString()), l.currency)}`,
        type: 'loan',
        metadata: { onClick: () => onViewChange('loans') }
      });
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
            <DollarSign className="w-6 h-6 text-emerald-500 animate-bounce" />
          </div>
          <div className="text-slate-400 font-medium">Loading Dashboard...</div>
        </div>
      </div>
    );
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    try {
      setUploading(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-${Math.random()}.${fileExt}`;
      const filePath = `avatars/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      await updateProfile({ avatar_url: publicUrl });
      alert('Avatar updated successfully!');
    } catch (error) {
      console.error('Error uploading avatar:', error);
      alert('Error uploading avatar');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    try {
      const { error } = await updateProfile({ 
        name: editName,
        notification_settings: notificationSettings
      });
      if (error) throw error;
      alert('Profile updated successfully!');
      onViewChange?.('profile');
    } catch (error) {
      console.error('Error saving profile:', error);
      alert('Error saving profile');
    }
  };

  const handleToggleNotification = async (key: keyof typeof notificationSettings) => {
    const newStatus = !notificationSettings[key];
    const newSettings = { ...notificationSettings, [key]: newStatus };
    
    // Optimistic update
    setNotificationSettings(newSettings);
    
    try {
      if (user) {
        const { error } = await updateProfile({ notification_settings: newSettings });
        if (error) throw error;
      }
    } catch (error) {
      console.error('Error saving notification setting:', error);
      // Revert on error
      setNotificationSettings(notificationSettings);
      alert('Failed to save setting. Please try again.');
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    try {
      setIsDeleting(true);
      const { error } = await deleteAccount();
      if (error) throw error;
    } catch (error) {
      console.error('Error deleting account:', error);
      alert('Error deleting account. Please try again.');
    } finally {
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const statCards = [
    { label: 'Total Loans', value: formatCurrency(totalLoaned, displayCurrency), sub: `${filteredLoans.length} Result${filteredLoans.length !== 1 ? 's' : ''}`, color: 'stat-card-blue', icon: Banknote, pattern: 'from-blue-400/20 to-transparent', view: 'loans' },
    { label: 'Total Collected', value: formatCurrency(totalCollected, displayCurrency), sub: 'From Results', color: 'stat-card-green', icon: TrendingUp, pattern: 'from-emerald-400/20 to-transparent', view: 'payments' },
    { label: 'Pending', value: formatCurrency(totalOutstanding, displayCurrency), sub: 'From Results', color: 'stat-card-orange', icon: Clock, pattern: 'from-orange-400/20 to-transparent', view: 'payments' },
    { label: 'Borrowers', value: filteredBorrowers.length.toString(), sub: 'In Current View', color: 'stat-card-indigo', icon: Users, pattern: 'from-cyan-400/20 to-transparent', view: 'borrowers' },
  ];

  const renderContent = () => {
    switch (activeView) {
      case 'borrowers':
        return (
          <div className="bg-white rounded-2xl md:rounded-[2.5rem] shadow-soft border border-slate-100 overflow-hidden mb-12">
            <div className="p-6 md:p-10 border-b border-slate-50">
              <h3 className="text-xl md:text-2xl font-bold text-slate-900 font-display">Borrowers List</h3>
            </div>
            {/* Horizontal Scroll Hint for Mobile */}
            <div className="md:hidden flex items-center justify-end px-6 py-2 bg-slate-50/50 border-b border-slate-50">
              <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2">
                Swipe to view more <ArrowRight className="w-3 h-3 animate-pulse" />
              </span>
            </div>
            <div className="overflow-x-auto scrollbar-hide">
              <table className="w-full text-left">
                <thead className="bg-slate-50/50">
                  <tr>
                    <th className="px-6 md:px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em]">Borrower Name</th>
                    <th className="px-6 md:px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em]">Total Loans</th>
                    <th className="px-6 md:px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em]">Status</th>
                    <th className="px-6 md:px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.15em]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {connectedBorrowers.map(borrower => {
                    const borrowerLoans = loans.filter(l => l.borrower_id === borrower.id);
                    const totalAmount = borrowerLoans.reduce((sum, l) => sum + parseFloat(l.total_amount.toString()), 0);
                    return (
                      <tr key={borrower.id} className="hover:bg-slate-50/30 transition-colors group">
                        <td className="px-10 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white shadow-soft bg-slate-100 flex-shrink-0">
                              {borrower.avatar_url ? (
                                <img src={borrower.avatar_url} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold uppercase">{borrower.name.charAt(0)}</div>
                              )}
                            </div>
                            <div>
                              <p className="text-slate-900 font-bold">{borrower.name}</p>
                              <p className="text-slate-400 text-xs font-medium">{borrower.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-10 py-6 font-bold text-slate-700">{formatCurrency(totalAmount)}</td>
                        <td className="px-10 py-6">
                          <span className={`${borrowerLoans.length > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'} px-4 py-1.5 rounded-xl text-[10px] font-bold tracking-wider`}>
                            {borrowerLoans.length > 0 ? 'ACTIVE LOAN' : 'CONNECTED'}
                          </span>
                        </td>
                        <td className="px-10 py-6">
                          <button 
                            onClick={() => {
                              setShowCreateLoan(true);
                            }}
                            className="p-2 text-slate-300 hover:text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all"
                          >
                            <Plus className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {connectedBorrowers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-10 py-24 text-center">
                        <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-200">
                          <Users className="w-8 h-8" />
                        </div>
                        <h4 className="text-lg font-bold text-slate-900">No connected borrowers</h4>
                        <p className="text-slate-400 text-sm mt-1">Share your lender code to start connecting.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );
      case 'loans':
        return (
          <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] border border-slate-100 shadow-soft overflow-hidden">
            <div className="p-6 lg:p-10 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 lg:gap-6">
              <div>
                <h3 className="text-xl lg:text-2xl font-black text-slate-900 font-display">Active Loans</h3>
                <p className="text-slate-400 text-sm mt-1 font-medium">Manage and monitor all issued loans</p>
              </div>
                <button 
                  onClick={() => setShowCreateLoan(true)}
                  className="bg-emerald-500 text-white px-6 py-2.5 rounded-2xl font-bold text-sm shadow-lg shadow-emerald-100 hover:bg-emerald-600 transition-all active:scale-95 flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  New Loan
                </button>
            </div>
            {/* Horizontal Scroll Hint for Mobile */}
            <div className="md:hidden flex items-center justify-end px-6 py-2 bg-slate-50/50 border-b border-slate-50">
              <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2">
                Swipe to view more <ArrowRight className="w-3 h-3 animate-pulse" />
              </span>
            </div>
            <div className="overflow-x-auto">
              {loans.length === 0 ? (
                <div className="py-24 text-center">
                   <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-4 text-slate-200">
                     <Banknote className="w-10 h-10" />
                   </div>
                   <h4 className="text-lg font-bold text-slate-900">No loans found</h4>
                   <p className="text-slate-400 text-sm mt-1">Start by creating your first loan agreement.</p>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-50">
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Borrower</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Loan Amount</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Frequency</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Remaining Balance</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map(loan => {
                      const borrower = uniqueBorrowers.find(b => b.id === loan.borrower_id);
                      return (
                        <tr key={loan.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-none group">
                          <td className="px-10 py-6">
                            <div className="flex items-center gap-4">
                              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden border-2 border-white shadow-soft">
                                {borrower?.avatar_url ? (
                                  <img src={borrower.avatar_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <UserIcon className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                              <span className="font-bold text-slate-900">{borrower?.name || 'Unknown'}</span>
                            </div>
                          </td>
                          <td className="px-10 py-6">
                            <span className="font-bold text-slate-900">{formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)}</span>
                          </td>
                          <td className="px-10 py-6">
                            <span className="px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-wider">
                              {loan.payment_frequency}
                            </span>
                          </td>
                          <td className="px-10 py-6">
                            <span className="font-bold text-emerald-600">{formatCurrency(parseFloat(loan.remaining_balance.toString()), loan.currency)}</span>
                          </td>
                          <td className="px-10 py-6">
                            <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-black uppercase tracking-wider">
                              Active
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );
      case 'payments':
        return (
          <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] border border-slate-100 shadow-soft overflow-hidden">
             <div className="p-6 lg:p-10 border-b border-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-4 lg:gap-6">
              <div>
                <h3 className="text-xl lg:text-2xl font-black text-slate-900 font-display">Payment Ledger</h3>
                <p className="text-slate-400 text-sm mt-1 font-medium">Verify and manage borrower payment submissions</p>
              </div>
              <div className="flex items-center gap-4">
                {/* Global search is in TopBar, removing redundant local search for consistency */}
              </div>
            </div>
            {/* Horizontal Scroll Hint for Mobile */}
            <div className="md:hidden flex items-center justify-end px-6 py-2 bg-slate-50/50 border-b border-slate-50">
              <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2">
                Swipe to view more <ArrowRight className="w-3 h-3 animate-pulse" />
              </span>
            </div>
            <div className="overflow-x-auto">
              {allPayments.length === 0 ? (
                <div className="py-24 text-center">
                   <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-4 text-slate-200">
                     <HistoryIcon className="w-10 h-10" />
                   </div>
                   <h4 className="text-lg font-bold text-slate-900">No payments recorded</h4>
                   <p className="text-slate-400 text-sm mt-1">Incoming payments will appear here for approval.</p>
                </div>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-50">
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Borrower</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Amount</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allPayments.map(payment => {
                      const borrower = uniqueBorrowers.find(b => b.id === payment.loan?.borrower_id);
                      return (
                        <tr key={payment.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-none group">
                          <td className="px-10 py-6">
                            <div className="flex items-center gap-4">
                              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden">
                                {borrower?.avatar_url ? (
                                  <img src={borrower.avatar_url} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <UserIcon className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                              <span className="font-bold text-slate-900">{borrower?.name || 'Unknown'}</span>
                            </div>
                          </td>
                          <td className="px-10 py-6">
                            <span className="font-black text-slate-900">{formatCurrency(parseFloat(payment.amount.toString()), payment.loan?.currency)}</span>
                          </td>
                          <td className="px-10 py-6 text-slate-500 text-sm">
                            {new Date(payment.payment_date).toLocaleDateString()}
                          </td>
                          <td className="px-10 py-6">
                            {getStatusBadge(payment.status)}
                          </td>
                          <td className="px-10 py-6">
                            {payment.status === 'pending' && (
                              <div className="flex items-center justify-center gap-3">
                                <button 
                                  onClick={() => handleUpdatePaymentStatus(payment.id, payment.loan_id, payment.amount, 'approved')}
                                  className="group flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-500 hover:text-white transition-all shadow-sm active:scale-95"
                                  title="Approve Settlement"
                                >
                                  <CheckCircleIcon className="w-4 h-4 group-hover:scale-110 transition-transform" />
                                  <span className="text-[10px] font-black uppercase tracking-wider">Approve</span>
                                </button>
                                <button 
                                  onClick={() => handleUpdatePaymentStatus(payment.id, payment.loan_id, payment.amount, 'rejected')}
                                  className="group flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-500 hover:text-white transition-all shadow-sm active:scale-95"
                                  title="Reject Settlement"
                                >
                                  <XCircleIcon className="w-4 h-4 group-hover:scale-110 transition-transform" />
                                  <span className="text-[10px] font-black uppercase tracking-wider">Reject</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );
      case 'edit-profile':
        return (
          <div className="max-w-2xl mx-auto space-y-8 lg:space-y-10 pb-20 mt-4 lg:mt-10">
             <div className="px-2 lg:px-0">
                <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">Edit Profile</h3>
                <p className="text-slate-400 font-medium mt-1 text-sm lg:text-base">Update your personal information and profile picture</p>
             </div>
             <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 border border-slate-100 shadow-soft space-y-8">
                <div className="flex flex-col items-center gap-6">
                   <div className="w-32 h-32 rounded-[3.5rem] bg-slate-100 flex items-center justify-center overflow-hidden border-4 border-white shadow-soft relative group">
                      {uploading ? (
                        <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
                      ) : user?.avatar_url ? (
                        <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon className="w-12 h-12 text-slate-400" />
                      )}
                      <label className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer">
                         <Camera className="w-6 h-6 text-white" />
                         <input type="file" className="hidden" onChange={handleAvatarUpload} accept="image/*" />
                      </label>
                   </div>
                   <label className="text-xs font-bold text-emerald-600 uppercase tracking-widest cursor-pointer hover:underline">
                      Change Photo
                      <input type="file" className="hidden" onChange={handleAvatarUpload} accept="image/*" />
                   </label>
                </div>

                <div className="space-y-6">
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6">
                      <div>
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Full Name</label>
                         <input 
                           type="text" 
                           value={editName} 
                           onChange={(e) => setEditName(e.target.value)}
                           className="w-full bg-slate-50 border-none rounded-xl py-3 px-4 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500/20" 
                         />
                      </div>
                      <div>
                         <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Email Address</label>
                         <input type="email" defaultValue={user?.email} disabled className="w-full bg-slate-50/50 border-none rounded-xl py-3 px-4 font-bold text-slate-400 cursor-not-allowed" />
                      </div>
                   </div>
                   <div className="flex gap-4 pt-4">
                      <button 
                        onClick={() => onViewChange?.('profile')}
                        className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all"
                      >
                         Cancel
                      </button>
                      <button 
                        onClick={handleSaveProfile}
                        className="flex-1 py-4 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-100"
                      >
                         Save Changes
                      </button>
                   </div>
                </div>
             </div>
          </div>
        );
      case 'reports':
        return (
          <div className="space-y-8 lg:space-y-10 pb-20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
               <div>
                  <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">Financial Reports</h3>
                  <p className="text-slate-400 font-medium mt-1 text-sm lg:text-lg">Detailed analysis of your lending performance</p>
               </div>
               <div className="bg-white p-2 rounded-2xl shadow-soft border border-slate-50 flex gap-1">
                  {['Weekly', 'Monthly', 'Quarterly'].map(period => (
                    <button key={period} className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${period === 'Monthly' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-100' : 'text-slate-400 hover:bg-slate-50'}`}>
                      {period}
                    </button>
                  ))}
               </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 lg:gap-10">
               <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 border border-slate-100 shadow-soft overflow-hidden">
                  <div className="flex justify-between items-center mb-8 lg:mb-10">
                     <h4 className="text-xl font-bold text-slate-900 border-l-4 border-emerald-500 pl-4 leading-none">Collections Over Time</h4>
                     <BarChart3 className="w-6 h-6 text-slate-300" />
                  </div>
                  {allPayments.length === 0 ? (
                    <div className="h-64 flex items-center justify-center">
                      <p className="text-slate-400 text-center text-sm lg:text-base">No payments received yet to show trends.</p>
                    </div>
                  ) : (
                    <div className="h-64 flex items-end justify-between gap-4 px-4 pb-8 border-b border-slate-50">
                       {[45, 60, 40, 85, 55, 75, 90, 65, 80, 50, 70, 85].map((val, i) => (
                          <div key={i} className="flex-1 bg-slate-50 rounded-lg relative group h-full flex items-end">
                             <div 
                                className="w-full bg-emerald-500/10 group-hover:bg-emerald-500/30 transition-all rounded-lg"
                                style={{ height: `${val}%` }}
                             ></div>
                             {i % 3 === 0 && (
                               <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-[10px] font-bold text-slate-400 uppercase tracking-tighter">
                                 Month {i + 1}
                               </span>
                             )}
                          </div>
                       ))}
                    </div>
                  )}
               </div>

               <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 border border-slate-100 shadow-soft">
                  <h4 className="text-lg lg:text-xl font-bold text-slate-900 mb-8 lg:mb-10 border-l-4 border-blue-500 pl-4 leading-none">Portfolio Distribution</h4>
                  {loans.length === 0 ? (
                    <div className="py-12 flex items-center justify-center">
                      <p className="text-slate-400 text-center text-sm lg:text-base">No active loans in your portfolio.</p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-6 lg:space-y-8">
                         {[
                           { label: 'Active Loans', progress: 75, color: 'bg-emerald-500', val: formatCurrency(totalLoaned) },
                           { label: 'Outstanding Debt', progress: 25, color: 'bg-amber-500', val: formatCurrency(totalOutstanding) },
                           { label: 'Collected Interest', progress: 15, color: 'bg-indigo-500', val: formatCurrency(totalCollected) }
                         ].map((item, i) => (
                            <div key={i} className="space-y-3">
                               <div className="flex justify-between text-sm">
                                  <span className="font-bold text-slate-500">{item.label}</span>
                                  <span className="font-black text-slate-900">{item.val}</span>
                               </div>
                               <div className="h-3 bg-slate-50 rounded-full overflow-hidden">
                                  <div className={`h-full ${item.color} rounded-full`} style={{ width: `${item.progress}%` }}></div>
                               </div>
                            </div>
                         ))}
                      </div>
                      <div className="mt-12 p-6 bg-slate-50/50 rounded-2xl border border-slate-50">
                         <p className="text-xs text-slate-500 font-medium leading-relaxed italic">
                           * Reports are automatically generated based on real-time transaction data from the blockchain.
                         </p>
                      </div>
                    </>
                  )}
               </div>
            </div>
          </div>
        );
      case 'settings':
        return (
          <div className="max-w-4xl mx-auto space-y-8 lg:space-y-10 pb-20">
             <div className="px-2 lg:px-0">
                <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">Settings</h3>
                <p className="text-slate-400 font-medium mt-1 text-sm lg:text-base">Configure your dashboard and system preferences</p>
             </div>

             <div className="space-y-6">
                <div className="bg-white rounded-[2.5rem] p-10 border border-slate-100 shadow-soft">
                   <h4 className="text-lg font-bold text-slate-900 mb-8 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center">
                         <Bell className="w-4 h-4" />
                      </div>
                      Notification Settings
                   </h4>
                   <div className="space-y-6">
                      {[
                        { id: 'payment_alerts', label: 'Payment Alerts', desc: 'Get notified when a borrower submits a payment' },
                        { id: 'borrower_alerts', label: 'New Borrowers', desc: 'Alert when a new account is registered' },
                        { id: 'system_alerts', label: 'System Updates', desc: 'Critical maintenance and feature notifications' }
                       ].map((item, i) => (
                        <div 
                          key={i} 
                          onClick={() => handleToggleNotification(item.id as any)}
                          className="flex justify-between items-center py-5 border-b border-slate-50 last:border-none cursor-pointer group/item hover:bg-slate-50/50 -mx-4 px-4 rounded-xl transition-colors"
                        >
                           <div>
                              <p className="font-bold text-slate-900 group-hover/item:text-emerald-600 transition-colors uppercase text-xs tracking-tight">{item.label}</p>
                              <p className="text-[10px] text-slate-400 mt-1 font-medium">{item.desc}</p>
                           </div>
                           <button 
                             type="button"
                             className={`w-12 h-6 rounded-full relative transition-all duration-300 ${notificationSettings[item.id as keyof typeof notificationSettings] ? 'bg-emerald-500 shadow-lg shadow-emerald-100' : 'bg-slate-200'}`}
                           >
                              <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-all duration-300 shadow-sm ${notificationSettings[item.id as keyof typeof notificationSettings] ? 'translate-x-6' : 'translate-x-0'}`}></div>
                           </button>
                        </div>
                      ))}
                   </div>
                </div>

                <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 border border-slate-100 shadow-soft">
                   <h4 className="text-base lg:text-lg font-bold text-slate-900 mb-6 lg:mb-8 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center">
                         <SettingsIcon className="w-4 h-4" />
                      </div>
                      System Information
                   </h4>
                   <div className="grid grid-cols-2 gap-8">
                      <div>
                         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Primary Language</p>
                         <p className="text-lg font-bold text-slate-900">English (United States)</p>
                      </div>
                      <div>
                         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">System Timezone</p>
                         <p className="text-lg font-bold text-slate-900">New York (GMT-5)</p>
                      </div>
                   </div>
                </div>

                 <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 text-white shadow-xl shadow-slate-200 relative overflow-hidden group mt-6">
                    <div className="relative z-10">
                      <h4 className="text-lg font-bold mb-2 flex items-center gap-3">
                         <div className="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center backdrop-blur-md">
                            <Users className="w-4 h-4" />
                         </div>
                         Your Lender Code
                      </h4>
                      <p className="text-slate-300 text-xs mb-6 font-medium opacity-80">Share this unique code with your borrowers so they can connect to your dashboard and submit payments.</p>
                      
                      <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-white/10 flex items-center justify-between">
                         <span className="text-3xl font-black tracking-[0.2em] font-mono">{user?.lender_code || '---'}</span>
                         <button 
                           onClick={() => {
                             if (user?.lender_code) {
                               navigator.clipboard.writeText(user.lender_code);
                               alert('Lender code copied to clipboard!');
                             }
                           }}
                           className="px-6 py-2 bg-emerald-500 text-white rounded-xl font-bold text-xs hover:bg-emerald-600 transition-all shadow-lg active:scale-95">
                            Copy Code
                         </button>
                      </div>
                    </div>
                    <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl"></div>
                 </div>

                <div className="bg-white rounded-[2.5rem] p-10 border border-slate-100 shadow-soft border-red-50">
                   <h4 className="text-lg font-bold text-red-600 mb-8 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-red-50 text-red-500 flex items-center justify-center">
                         <XCircleIcon className="w-4 h-4" />
                      </div>
                      Danger Zone
                   </h4>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center p-6 bg-red-50/50 rounded-2xl border border-red-100">
                         <div>
                            <p className="font-bold text-red-900">Sign Out</p>
                            <p className="text-xs text-red-600 mt-1">End your current administrative session</p>
                         </div>
                         <button 
                           onClick={() => signOut()}
                           className="px-6 py-2 bg-red-600 text-white rounded-xl font-bold text-xs hover:bg-red-700 transition-all shadow-lg shadow-red-100"
                         >
                            Logout
                         </button>
                      </div>
                      <div className="flex justify-between items-center p-6 bg-red-50/50 rounded-2xl border border-red-100">
                         <div>
                            <p className="font-bold text-red-900">Delete Account</p>
                            <p className="text-xs text-red-600 mt-1">Permanently remove your account and all associated data</p>
                         </div>
                         <button 
                           onClick={() => setShowDeleteModal(true)}
                           className="px-6 py-2 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all shadow-lg shadow-slate-100"
                         >
                            Delete Account
                         </button>
                      </div>
                    </div>
                </div>
             </div>
          </div>
        );
      case 'profile':
        return (
          <div className="max-w-4xl mx-auto py-12">
            <div className="bg-white rounded-[3rem] shadow-soft border border-slate-100 overflow-hidden">
               <div className="h-48 bg-gradient-to-r from-emerald-500 to-cyan-500 relative">
                     <div className="absolute -bottom-16 left-12">
                     <div className="w-32 h-32 rounded-[3.5rem] bg-white p-2 shadow-xl">
                        <div className="w-full h-full rounded-[3rem] bg-slate-100 flex items-center justify-center overflow-hidden">
                           {user?.avatar_url ? (
                             <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                           ) : (
                             <UserIcon className="w-12 h-12 text-slate-400" />
                           )}
                        </div>
                     </div>
                  </div>
               </div>
               <div className="pt-24 px-12 pb-12">
                  <div className="flex justify-between items-start">
                     <div>
                        <h3 className="text-4xl font-black text-slate-900 font-display">{user?.name}</h3>
                        <p className="text-slate-500 font-bold flex items-center gap-2 mt-1">
                          <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
                          System Administrator
                        </p>
                     </div>
                     <button 
                        onClick={() => onViewChange?.('edit-profile')}
                        className="px-8 py-3 bg-slate-900 text-white rounded-[1.5rem] font-bold text-sm hover:bg-slate-800 transition-all shadow-lg active:scale-95"
                     >
                        Edit Profile
                     </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-16">
                     <div className="p-10 rounded-[2.5rem] bg-slate-50/50 border border-slate-50">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Account Information</p>
                        <div className="space-y-6">
                           <div>
                              <p className="text-[10px] text-slate-400 font-black uppercase mb-1">Email Address</p>
                              <p className="text-lg font-bold text-slate-900">{user?.email}</p>
                           </div>
                           <div>
                              <p className="text-[10px] text-slate-400 font-black uppercase mb-1">User ID</p>
                              <p className="text-sm font-bold text-slate-900 font-mono tracking-tighter opacity-70">{user?.id}</p>
                           </div>
                        </div>
                     </div>
                     <div className="p-10 rounded-[2.5rem] bg-slate-50/50 border border-slate-50">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Account Status</p>
                        <div className="space-y-6">
                           <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-400 font-black uppercase">Verified Identity</span>
                              <CheckCircleIcon className="w-6 h-6 text-emerald-500" />
                           </div>
                        </div>
                     </div>
                  </div>
               </div>
            </div>
          </div>
        );
      default:
        return (
          <>
            {/* Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8 mb-8 md:mb-12">
              {statCards.map((card, idx) => (
                <div 
                  key={idx} 
                  onClick={() => onViewChange?.(card.view as any)}
                  className={`${card.color} rounded-2xl md:rounded-[2rem] p-5 md:p-8 text-white relative overflow-hidden group hover:scale-[1.02] transition-all duration-500 cursor-pointer shadow-lg`}
                >
                  <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-4 md:mb-6">
                      <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-xl md:rounded-2xl flex items-center justify-center backdrop-blur-md group-hover:rotate-6 transition-transform">
                        <card.icon className="w-5 h-5 md:w-6 md:h-6 text-white" />
                      </div>
                      <p className="text-white/90 text-[10px] font-bold uppercase tracking-widest leading-none">{card.label}</p>
                    </div>
                    <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold font-display tracking-tight leading-none truncate">{card.value}</h3>
                    <p className="text-white/70 text-[10px] mt-3 font-semibold uppercase tracking-widest">{card.sub}</p>
                  </div>
                  
                  {/* Decorative Patterns */}
                  <div className={`absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-gradient-to-br ${card.pattern} rounded-bl-full opacity-60`}></div>
                  <div className="absolute -bottom-6 -left-6 w-24 h-24 bg-white/10 rounded-full blur-2xl"></div>
                </div>
              ))}
            </div>

            {/* Pending Payments Alert */}
            {pendingPayments.length > 0 && (
              <div className="bg-amber-50 border border-amber-100 rounded-[2rem] p-6 mb-8 flex items-center justify-between shadow-soft">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-600">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="font-bold text-amber-900">Pending Approvals</h4>
                    <p className="text-amber-700 text-sm">{pendingPayments.length} payment requests are waiting for your review.</p>
                  </div>
                </div>
                <button
                  onClick={() => onViewChange?.('payments')}
                  className="px-6 py-2.5 bg-amber-600 text-white rounded-2xl font-bold hover:bg-amber-700 transition-all shadow-lg shadow-amber-200"
                >
                  Review Now
                </button>
              </div>
            )}

            {/* Main Content Card */}
            <div className="bg-white rounded-[3rem] shadow-soft border border-slate-100 overflow-hidden mb-12">
              <div className="p-10 border-b border-slate-50">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                  <div>
                    <h3 className="text-2xl font-bold text-slate-900 font-display tracking-tight">Active Borrowers</h3>
                    <p className="text-slate-400 text-sm mt-1 font-medium">Track and manage your lending portfolio</p>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <button
                      onClick={() => setShowCreateLoan(true)}
                      className="flex items-center gap-3 px-8 py-3.5 bg-emerald-500 text-white rounded-2xl font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-200 active:scale-95"
                    >
                      <Plus className="w-5 h-5" />
                      <span>Create Loan</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50/30">
                    <tr>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Borrower Name</th>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Loan Amount</th>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Paid Amount</th>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Remaining</th>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Plan</th>
                      <th className="px-10 py-5 text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filteredBorrowers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-10 py-32 text-center">
                          <div className="flex flex-col items-center">
                            <div className="w-20 h-20 bg-slate-50 rounded-[2rem] flex items-center justify-center mb-6 text-slate-200">
                              <Users className="w-10 h-10" />
                            </div>
                            <p className="text-slate-400 font-bold text-lg">No borrowers found</p>
                            <p className="text-slate-300 text-sm mt-1">Try share your lender code to connect with borrowers</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredBorrowers.map((borrower) => {
                        const borrowerLoans = loans.filter(l => l.borrower_id === borrower.id);
                        const totalAmount = borrowerLoans.reduce((sum, l) => sum + parseFloat(l.total_amount.toString()), 0);
                        const remainingBalance = borrowerLoans.reduce((sum, l) => sum + parseFloat(l.remaining_balance.toString()), 0);
                        const paidAmount = totalAmount - remainingBalance;
                        const hasActiveLoan = borrowerLoans.some(l => parseFloat(l.remaining_balance.toString()) > 0);
                        const frequencies = Array.from(new Set(borrowerLoans.map(l => l.payment_frequency)));

                        return (
                          <tr 
                            key={borrower.id} 
                            onClick={() => onViewChange?.('borrowers')}
                            className="hover:bg-slate-50/30 transition-colors group cursor-pointer border-b border-slate-50 last:border-none"
                          >
                            <td className="px-10 py-6">
                              <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white shadow-soft bg-slate-100 flex-shrink-0 group-hover:scale-105 transition-transform">
                                  {borrower.avatar_url ? (
                                    <img src={borrower.avatar_url} alt="" className="w-full h-full object-cover" />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold uppercase">
                                      {borrower.name.charAt(0)}
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <p className="text-slate-900 font-bold group-hover:text-emerald-600 transition-colors">{borrower.name}</p>
                                  <p className="text-slate-400 text-xs font-medium">{borrower.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-10 py-6 font-bold text-slate-600 text-sm">
                              {formatCurrency(totalAmount)}
                            </td>
                            <td className="px-10 py-6 font-bold text-emerald-600 text-sm">
                              {formatCurrency(paidAmount)}
                            </td>
                            <td className="px-10 py-6 font-black text-slate-900">
                              {formatCurrency(remainingBalance)}
                            </td>
                            <td className="px-10 py-6">
                              <span className="text-slate-500 text-xs font-bold uppercase tracking-tight bg-slate-100 px-3 py-1 rounded-lg">
                                {borrowerLoans.length === 0 ? 'NO LOANS' : (frequencies.length > 1 ? 'MULTIPLE' : frequencies[0])}
                              </span>
                            </td>
                            <td className="px-10 py-6">
                              <span className={`inline-flex items-center px-4 py-1.5 rounded-xl text-[10px] font-black tracking-widest ${
                                borrowerLoans.length === 0 ? 'bg-slate-100 text-slate-400' :
                                hasActiveLoan ? 'bg-emerald-50 text-emerald-500' : 'bg-emerald-100/50 text-emerald-600'
                              }`}>
                                {borrowerLoans.length === 0 ? 'CONNECTED' : (hasActiveLoan ? 'ACTIVE' : 'PAID')}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <Layout 
      title="Owner Dashboard" 
      activeView={activeView} 
      onViewChange={onViewChange}
      searchTerm={searchTerm}
      onSearch={onSearch}
      searchResults={searchResults}
    >
      {renderContent()}

      {showCreateLoan && (
        <CreateLoanModal
          onClose={() => setShowCreateLoan(false)}
          onSuccess={() => {
            setShowCreateLoan(false);
            loadLoans();
          }}
        />
      )}

      {showPaymentRequests && (
        <PaymentRequestsModal
          payments={pendingPayments}
          onClose={() => setShowPaymentRequests(false)}
          onSuccess={() => {
            setShowPaymentRequests(false);
            loadPendingPayments();
            loadLoans();
          }}
        />
      )}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowDeleteModal(false)}></div>
          <div className="bg-white rounded-[3rem] p-12 max-w-md w-full relative z-10 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 bg-red-50 rounded-[2rem] flex items-center justify-center mb-8 mx-auto text-red-500">
              <XCircleIcon className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 text-center mb-4">Delete Admin Account?</h3>
            <p className="text-slate-500 text-center mb-8 leading-relaxed">
              This action is permanent. All loan records, borrower data, and payment history associated with this account will be permanently deleted.
            </p>
            
            <div className="space-y-6">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 text-center">
                  Type <span className="text-red-500">DELETE</span> to confirm
                </p>
                <input 
                  type="text" 
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  className="w-full bg-slate-50 border-none rounded-2xl py-4 px-6 font-bold text-center text-slate-900 focus:ring-2 focus:ring-red-500/20"
                  placeholder="DELETE"
                />
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1 py-4 bg-slate-100 text-slate-600 rounded-2xl font-bold hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button 
                  disabled={deleteConfirmText !== 'DELETE' || isDeleting}
                  onClick={handleDeleteAccount}
                  className="flex-1 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-100 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isDeleting ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Delete Account'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};
