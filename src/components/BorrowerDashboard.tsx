import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase, Loan, Payment, User } from '../lib/supabase';
import { 
  TrendingUp, 
  Banknote, 
  Coins,
  DollarSign, 
  History as HistoryIcon,
  User as UserIcon,
  Users,
  BarChart3,
  Settings as SettingsIcon,
  Bell,
  Loader2,
  Camera,
  XCircle,
  LogOut,
  ArrowRight
} from 'lucide-react';
import { SubmitPaymentModal } from './SubmitPaymentModal';
import { Layout } from './Layout';
import { formatCurrency } from '../lib/utils';
import confetti from 'canvas-confetti';
import { SearchResult } from '../types';
import { sendNotification } from '../lib/onesignal';

export const BorrowerDashboard: React.FC<{ 
  activeView: string; 
  onViewChange: (view: string) => void; 
  searchTerm: string;
  onSearch: (term: string) => void;
}> = ({ activeView, onViewChange, searchTerm, onSearch }) => {
  const { user, updateProfile, deleteAccount, signOut } = useAuth();
  const [loans, setLoans] = useState<Loan[]>([]);
  const [payments, setPayments] = useState<(Payment & { loan: Loan })[]>([]);
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [showSubmitPayment, setShowSubmitPayment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [connectedLender, setConnectedLender] = useState<User | null>(null);
  const [editName, setEditName] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState({
    payment_alerts: true,
    due_date_alerts: true,
    borrower_alerts: true,
    system_alerts: true
  });
  const [celebratedLoans, setCelebratedLoans] = useState<Set<string>>(new Set());
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationName, setCelebrationName] = useState('');

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      if (user.notification_settings) {
        setNotificationSettings(user.notification_settings as any);
      }
    }
  }, [user]);

  useEffect(() => {
    loadLoans();
    loadPayments();
    loadConnectedLender();

    const loansSubscription = supabase
      .channel('borrower_loans_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loans' }, () => {
        loadLoans();
      })
      .subscribe();

    const paymentsSubscription = supabase
      .channel('borrower_payments_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, (payload) => {
        console.log('Payment change received:', payload);
        loadPayments();
        loadLoans();
      })
      .subscribe((status) => {
        console.log('Payments subscription status:', status);
      });

    const connectionsSubscription = supabase
      .channel('borrower_connections_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, () => {
        loadConnectedLender();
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
        .select('*')
        .eq('borrower_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const loadedLoans = data || [];
      setLoans(loadedLoans);
      
      // Check for newly completed loans and fire confetti
      loadedLoans.forEach(loan => {
        const balance = parseFloat(loan.remaining_balance.toString());
        if (balance <= 0 && !celebratedLoans.has(loan.id)) {
          setCelebratedLoans(prev => new Set([...prev, loan.id]));
          setCelebrationName(user?.name?.split(' ')[0] || 'you');
          setShowCelebration(true);
          // Fire confetti flowers
          const duration = 4000;
          const end = Date.now() + duration;
          const colors = ['#22c55e', '#a855f7', '#ec4899', '#f59e0b', '#3b82f6', '#ef4444'];
          const interval = setInterval(() => {
            if (Date.now() > end) { clearInterval(interval); return; }
            confetti({
              particleCount: 6,
              spread: 80,
              startVelocity: 55,
              origin: { x: Math.random(), y: Math.random() - 0.2 },
              colors,
              shapes: ['circle', 'square'],
            });
          }, 120);
          // Auto-hide celebration after 5s
          setTimeout(() => setShowCelebration(false), 5000);
        }
      });
    } catch (error) {
      console.error('Error loading loans:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadPayments = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('payments')
        .select(`
          *,
          loan:loans!inner(*)
        `)
        .eq('loans.borrower_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPayments(data || []);
    } catch (error) {
      console.error('Error loading payments:', error);
    }
  };

  const loadConnectedLender = async () => {
    try {
      const { data: connection, error } = await supabase
        .from('connections')
        .select(`
          lender:users!connections_lender_id_fkey(*)
        `)
        .eq('borrower_id', user?.id)
        .maybeSingle();

      if (error) throw error;
      if (connection) {
        setConnectedLender(connection.lender as unknown as User);
      } else {
        setConnectedLender(null);
      }
    } catch (error) {
      console.error('Error loading connected lender:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <span className="bg-emerald-100 text-emerald-600 px-3 py-1 rounded-full text-xs font-bold">PAID</span>;
      case 'rejected':
        return <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-xs font-bold">REJECTED</span>;
      case 'pending':
        return <span className="bg-amber-100 text-amber-600 px-3 py-1 rounded-full text-xs font-bold">PENDING</span>;
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-pulse flex flex-col items-center gap-4">
          <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center">
            <Coins className="w-6 h-6 text-emerald-500 animate-bounce" />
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

  const handleConnectToLender = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = (e.target as any).lender_code.value.trim().toUpperCase();
    if (!code) return;

    try {
      setIsDeleting(true); // Reusing loading state for simplicity or add a new one
      const { data: lender, error: lenderError } = await supabase
        .from('users')
        .select('id, name')
        .eq('lender_code', code)
        .eq('role', 'owner')
        .single();

      if (lenderError || !lender) throw new Error('Invalid lender code');

      const { error: connectError } = await supabase
        .from('connections')
        .insert({
          lender_id: lender.id,
          borrower_id: user?.id
        });

      if (connectError) {
        if (connectError.code === '23505') throw new Error('Already connected to this lender');
        throw connectError;
      }

      // Notify Borrower (In-app)
      await supabase.from('notifications').insert({
        user_id: user?.id,
        type: 'connection_established',
        title: 'Successfully Connected',
        message: `You are now connected to the lender: ${lender.name || 'Owner'}.`
      });

      // Notify Lender (In-app)
      await supabase.from('notifications').insert({
        user_id: lender.id,
        type: 'connection_established',
        title: 'New Connection',
        message: `A new borrower (${user?.name}) has connected to you.`
      });

      // Notify Lender (Push)
      sendNotification(
        lender.id,
        `New Borrower Connected: ${user?.name} has successfully linked to your lender account.`,
        "New Connection Received"
      );

      alert('Successfully connected to lender!');
      (e.target as HTMLFormElement).reset();
      loadLoans();
    } catch (error: any) {
      alert(error.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    try {
      const { error } = await updateProfile({ 
        name: editName,
        notification_settings: notificationSettings as any
      });
      if (error) throw error;
      alert('Profile updated successfully!');
      onViewChange?.('profile');
    } catch (error) {
      console.error('Error saving profile:', error);
      alert('Error saving profile');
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

  const handleToggleNotification = async (key: keyof typeof notificationSettings) => {
    const newStatus = !notificationSettings[key];
    const newSettings = { ...notificationSettings, [key]: newStatus };
    
    // Optimistic update
    setNotificationSettings(newSettings);
    
    try {
      if (user) {
        const { error } = await updateProfile({ notification_settings: newSettings as any });
        if (error) throw error;
      }
    } catch (error) {
      console.error('Error saving notification setting:', error);
      // Revert on error
      setNotificationSettings(notificationSettings);
      alert('Failed to save setting. Please try again.');
    }
  };

  const filteredPayments = payments.filter(p => {
    let searchStr = searchTerm.toLowerCase();
    
    // Quick currency symbol mapping
    if (searchStr.includes('$')) searchStr = searchStr.replace('$', 'usd');
    if (searchStr.includes('ush')) searchStr = searchStr.replace('ush', 'ugx');
    
    const status = p.status.toLowerCase();
    return (
      p.loan.id.toLowerCase().includes(searchStr) || 
      status.includes(searchStr) ||
      p.amount.toString().includes(searchStr) ||
      p.loan.currency.toLowerCase().includes(searchStr)
    );
  });

  const filteredLoans = loans.filter(l => {
    let searchStr = searchTerm.toLowerCase();
    
    // Quick currency symbol mapping
    if (searchStr.includes('$')) searchStr = searchStr.replace('$', 'usd');
    if (searchStr.includes('ush')) searchStr = searchStr.replace('ush', 'ugx');
    
    return (
      l.id.toLowerCase().includes(searchStr) ||
      l.payment_frequency.toLowerCase().includes(searchStr) ||
      l.currency.toLowerCase().includes(searchStr) ||
      l.total_amount.toString().includes(searchStr) ||
      l.remaining_balance.toString().includes(searchStr)
    );
  });

  const filteredTotalBorrowed = filteredLoans.reduce((sum, loan) => sum + parseFloat(loan.total_amount.toString()), 0);
  const filteredTotalRemaining = filteredLoans.reduce((sum, loan) => sum + parseFloat(loan.remaining_balance.toString()), 0);
  
  // Calculate Total Paid based on approved payments
  const filteredTotalPaid = payments
    .filter(p => p.status === 'approved')
    .reduce((sum, p) => sum + parseFloat(p.amount.toString()), 0);

  // Detect if filtered results share the same currency
  const activeCurrencies = Array.from(new Set(filteredLoans.map(l => l.currency)));
  const displayCurrency = activeCurrencies.length === 1 ? activeCurrencies[0] : undefined;

  // Compute dropdown results
  const searchResults: SearchResult[] = [];
  if (searchTerm.trim()) {
    // Add matching loans
    filteredLoans.slice(0, 5).forEach(l => {
      searchResults.push({
        id: l.id,
        title: `Loan: ${formatCurrency(parseFloat(l.total_amount.toString()), l.currency)}`,
        subtitle: `Balance: ${formatCurrency(parseFloat(l.remaining_balance.toString()), l.currency)} • ${l.payment_frequency}`,
        type: 'loan',
        metadata: { onClick: () => onViewChange('loans') }
      });
    });

    // Add matching payments
    filteredPayments.slice(0, 5).forEach(p => {
      searchResults.push({
        id: p.id,
        title: `Payment: ${formatCurrency(parseFloat(p.amount.toString()), p.loan.currency)}`,
        subtitle: `Status: ${p.status.toUpperCase()} • ${new Date(p.created_at).toLocaleDateString()}`,
        type: 'payment',
        metadata: { onClick: () => onViewChange('payments') }
      });
    });
  }

  const renderContent = () => {
    switch (activeView) {
      case 'loans':
        return (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl lg:text-3xl font-black text-slate-900 font-display">My Active Loans</h3>
                {connectedLender && (
                  <p className="inline-flex items-center gap-2 mt-2 px-3 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-xs font-bold border border-emerald-100">
                    <Users className="w-3 h-3" />
                    Connected to: {connectedLender.name}
                  </p>
                )}
                <p className="text-slate-400 text-sm mt-1 font-medium">Overview of your ongoing loan agreements</p>
              </div>
            </div>
            {loans.length === 0 ? (
              <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-12 lg:p-24 border border-slate-100 shadow-soft text-center">
                 <div className="w-16 lg:w-24 h-16 lg:h-24 bg-slate-50 rounded-[1.5rem] lg:rounded-[2.5rem] flex items-center justify-center mx-auto mb-6 text-slate-200">
                   <Banknote className="w-8 lg:w-12 h-8 lg:h-12" />
                 </div>
                 <h4 className="text-xl lg:text-2xl font-bold text-slate-900">No active loans found</h4>
                 <p className="text-slate-400 mt-2 max-w-xs mx-auto text-sm lg:text-base">You don't have any active loan at the moment. Contact your lender to get started.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {filteredLoans.map(loan => {
                  const paidAmount = parseFloat(loan.total_amount.toString()) - parseFloat(loan.remaining_balance.toString());
                  const progress = (paidAmount / parseFloat(loan.total_amount.toString())) * 100;
                  return (
                    <div key={loan.id} className="bg-white rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 border border-slate-100 shadow-soft group hover:scale-[1.02] transition-all duration-500">
                      <div className="flex justify-between items-start mb-6 lg:mb-8">
                        <div className="w-12 lg:w-14 h-12 lg:h-14 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-500">
                          <Banknote className="w-6 lg:w-7 h-6 lg:h-7" />
                        </div>
                        <span className="px-4 py-1.5 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-black tracking-widest uppercase">Active</span>
                      </div>
                      <p className="text-slate-400 text-[10px] font-black uppercase tracking-widest mb-1">Total Loan Amount</p>
                      <h4 className="text-3xl lg:text-4xl font-black text-slate-900 mb-6 lg:mb-8">{formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)}</h4>
                      
                      <div className="space-y-4 mb-6 lg:mb-8">
                        <div className="h-3 bg-slate-50 rounded-full overflow-hidden p-0.5">
                          <div 
                            className="h-full bg-emerald-500 rounded-full shadow-lg shadow-emerald-100 transition-all duration-1000"
                            style={{ width: `${progress}%` }}
                          ></div>
                        </div>
                        <div className="flex justify-between text-[11px] font-black uppercase tracking-widest">
                          <span className="text-slate-400">Repaid: <span className="text-emerald-500">{formatCurrency(paidAmount, loan.currency)}</span></span>
                          <span className="text-slate-400">Balance: <span className="text-slate-900">{formatCurrency(parseFloat(loan.remaining_balance.toString()), loan.currency)}</span></span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 border-t border-slate-50 pt-8">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Repayment</p>
                          <p className="text-lg font-bold text-slate-900">{formatCurrency(parseFloat(loan.payment_amount.toString()), loan.currency)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Frequency</p>
                          <p className="text-lg font-bold text-slate-900 capitalize">{loan.payment_frequency}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      case 'payments':
        return (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl lg:text-3xl font-black text-slate-900 font-display">Payment History</h3>
                <p className="text-slate-400 text-sm mt-1 font-medium">Track and monitor your loan repayments</p>
              </div>
              <button 
                onClick={() => {
                  const targetLoan = filteredLoans[0] || loans[0];
                  if (targetLoan) setSelectedLoan(targetLoan);
                  setShowSubmitPayment(true);
                }}
                className="bg-emerald-500 text-white px-8 py-3 rounded-2xl font-bold text-sm shadow-xl shadow-emerald-100 hover:bg-emerald-600 transition-all active:scale-95 flex items-center gap-2"
              >
                <DollarSign className="w-4 h-4" />
                New Payment
              </button>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-12 lg:p-24 border border-slate-100 shadow-soft text-center">
                 <div className="w-16 lg:w-24 h-16 lg:h-24 bg-slate-50 rounded-[1.5rem] lg:rounded-[2.5rem] flex items-center justify-center mx-auto mb-6 text-slate-200">
                   <HistoryIcon className="w-8 lg:w-12 h-8 lg:h-12" />
                 </div>
                 <h4 className="text-xl lg:text-2xl font-bold text-slate-900">No payments yet</h4>
                 <p className="text-slate-400 mt-2 max-w-xs mx-auto text-sm lg:text-base">Once you start repaying your loans, your transaction history will appear here.</p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl md:rounded-[3rem] border border-slate-100 shadow-soft overflow-hidden">
                {/* Horizontal Scroll Hint for Mobile */}
                <div className="md:hidden flex items-center justify-end px-6 py-2 bg-slate-50/50 border-b border-slate-50">
                  <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-2">
                    Swipe to view more <ArrowRight className="w-3 h-3 animate-pulse" />
                  </span>
                </div>
                <div className="overflow-x-auto p-1 scrollbar-hide">
                  <table className="w-full text-left min-w-[600px]">
                  <thead>
                    <tr className="border-b border-slate-50">
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Amount</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Loan Amount</th>
                      <th className="px-10 py-6 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayments.map(payment => (
                      <tr key={payment.id} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-none group">
                        <td className="px-10 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-emerald-50 group-hover:text-emerald-500 transition-colors">
                              <DollarSign className="w-5 h-5" />
                            </div>
                            <span className="font-black text-slate-900 text-lg">{formatCurrency(parseFloat(payment.amount.toString()), payment.loan?.currency)}</span>
                          </div>
                        </td>
                        <td className="px-10 py-6 text-slate-500 font-medium">
                          {new Date(payment.payment_date).toLocaleDateString(undefined, { dateStyle: 'long' })}
                        </td>
                        <td className="px-10 py-6 font-bold text-slate-700">
                          {formatCurrency(parseFloat(payment.loan?.total_amount.toString()), payment.loan?.currency)}
                        </td>
                        <td className="px-10 py-6">
                          {getStatusBadge(payment.status)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        );
      case 'reports':
        return (
          <div className="space-y-8 lg:space-y-10 pb-20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
               <div className="px-2 lg:px-0">
                  <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">My Financial Activity</h3>
                  <p className="text-slate-400 font-medium mt-1 text-sm lg:text-lg">Analysis of your loan repayments and status</p>
               </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 lg:gap-10">
               <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 border border-slate-100 shadow-soft">
                  <div className="flex justify-between items-center mb-8 lg:mb-10">
                     <h4 className="text-xl font-bold text-slate-900 border-l-4 border-emerald-500 pl-4 leading-none">Repayment Progress</h4>
                     <BarChart3 className="w-6 h-6 text-slate-300" />
                  </div>
                  <div className="space-y-8">
                     {loans.map(loan => {
                        const paidAmount = parseFloat(loan.total_amount.toString()) - parseFloat(loan.remaining_balance.toString());
                        const progress = (paidAmount / parseFloat(loan.total_amount.toString())) * 100;
                        return (
                           <div key={loan.id} className="space-y-3">
                              <div className="flex justify-between text-sm">
                                 <span className="font-bold text-slate-500">Loan ({formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)})</span>
                                 <span className="font-black text-slate-900">{progress.toFixed(1)}% Paid</span>
                              </div>
                              <div className="h-4 bg-slate-50 rounded-full overflow-hidden p-1 shadow-inner">
                                 <div className="h-full bg-emerald-500 rounded-full shadow-lg shadow-emerald-100" style={{ width: `${progress}%` }}></div>
                              </div>
                           </div>
                        );
                     })}
                     {loans.length === 0 && <p className="text-slate-400 text-center py-8">No active loans to report.</p>}
                  </div>
               </div>

               <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-6 lg:p-10 border border-slate-100 shadow-soft">
                  <h4 className="text-lg lg:text-xl font-bold text-slate-900 mb-8 lg:mb-10 border-l-4 border-blue-500 pl-4 leading-none">Repayment Schedule</h4>
                  {loans.length === 0 ? (
                    <div className="h-48 flex items-center justify-center">
                      <p className="text-slate-400 text-center text-sm lg:text-base">No active loans for projected repayments.</p>
                    </div>
                  ) : (
                    <>
                      <div className="h-48 flex items-end justify-between gap-2 px-2">
                         {[30, 45, 25, 60, 40, 55, 35].map((val, i) => (
                            <div key={i} className="flex-1 bg-slate-50 rounded-lg relative h-full flex items-end">
                               <div className="w-full bg-blue-500/20 hover:bg-blue-500/40 transition-colors rounded-lg" style={{ height: `${val}%` }}></div>
                            </div>
                         ))}
                      </div>
                      <p className="text-center text-[10px] lg:text-xs text-slate-400 font-bold uppercase tracking-widest mt-8">Projected Repayments (Next 7 Periods)</p>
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
                <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">Borrower Settings</h3>
                <p className="text-slate-400 font-medium mt-1 text-sm lg:text-base">Manage your account and notification preferences</p>
             </div>

             <div className="space-y-6">
                <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 border border-slate-100 shadow-soft">
                   <h4 className="text-base lg:text-lg font-bold text-slate-900 mb-6 lg:mb-8 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center">
                         <Bell className="w-4 h-4" />
                      </div>
                      Personal Notifications
                   </h4>
                   <div className="space-y-6">
                      {[
                        { id: 'payment_alerts', label: 'Payment Approvals', desc: 'Notify me when my payment is approved' },
                        { id: 'due_date_alerts', label: 'Upcoming Due Dates', desc: 'Reminders for my scheduled repayments' },
                        { id: 'system_alerts', label: 'System Announcements', desc: 'Updates about the LoanTrack service' }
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

                <div className="bg-white rounded-[2.5rem] p-10 border border-slate-100 shadow-soft">
                   <h4 className="text-lg font-bold text-slate-900 mb-8 flex items-center gap-3">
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
                         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Active Status</p>
                         <p className="text-lg font-bold text-emerald-600">Verified Account</p>
                      </div>
                   </div>
                </div>
                
                <div className="bg-white rounded-[2.5rem] p-10 border border-slate-100 shadow-soft border-red-50">
                    <h4 className="text-lg font-bold text-red-600 mb-8 flex items-center gap-3">
                       <div className="w-8 h-8 rounded-lg bg-red-50 text-red-500 flex items-center justify-center">
                          <LogOut className="w-4 h-4" />
                       </div>
                       Account Actions
                    </h4>
                    <div className="space-y-4">
                      <div className="flex justify-between items-center p-6 bg-red-50/50 rounded-2xl border border-red-100">
                         <div>
                            <p className="font-bold text-red-900">Sign Out</p>
                            <p className="text-xs text-red-600 mt-1">End your current session</p>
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

                 <div className="bg-white rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 border border-slate-100 shadow-soft mt-6">
                    <h4 className="text-base lg:text-lg font-bold text-slate-900 mb-6 lg:mb-8 flex items-center gap-3">
                       <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center">
                          <Users className="w-4 h-4" />
                       </div>
                       Connect to Lender
                    </h4>
                    <p className="text-slate-400 text-xs mb-8 font-medium">Enter the unique code provided by your lender to connect your accounts and view your loans.</p>
                    <form onSubmit={handleConnectToLender} className="flex gap-4">
                       <input 
                         name="lender_code"
                         type="text" 
                         placeholder="LEND-XXXX"
                         className="flex-1 bg-slate-50 border-none rounded-xl py-3 px-4 font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500/20 uppercase font-mono tracking-widest text-center" 
                         required
                       />
                       <button 
                         type="submit"
                         className="px-8 py-3 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all shadow-lg active:scale-95"
                       >
                         Connect
                       </button>
                    </form>
                 </div>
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
                   <div className="grid grid-cols-2 gap-6">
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
      case 'profile':
        return (
          <div className="max-w-4xl mx-auto py-8 lg:py-12">
            <div className="bg-white rounded-[2rem] lg:rounded-[3rem] shadow-soft border border-slate-100 overflow-hidden">
               <div className="h-40 lg:h-48 bg-gradient-to-r from-emerald-500 to-cyan-500 relative">
                  <div className="absolute -bottom-14 lg:-bottom-16 left-6 lg:left-12">
                     <div className="w-28 lg:w-32 h-28 lg:h-32 rounded-[2.5rem] lg:rounded-[3.5rem] bg-white p-2 shadow-xl">
                        <div className="w-full h-full rounded-[2rem] lg:rounded-[3rem] bg-slate-100 flex items-center justify-center overflow-hidden">
                           {user?.avatar_url ? (
                             <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                           ) : (
                             <UserIcon className="w-10 lg:w-12 h-10 lg:h-12 text-slate-400" />
                           )}
                        </div>
                     </div>
                  </div>
               </div>
               <div className="pt-20 lg:pt-24 px-6 lg:px-12 pb-8 lg:pb-12">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                     <div>
                        <h3 className="text-2xl lg:text-4xl font-black text-slate-900 font-display">{user?.name}</h3>
                        <p className="text-slate-500 font-bold flex items-center gap-2 mt-1 xl:text-lg">
                          <span className="w-2 c-2 lg:w-2.5 lg:h-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
                          Account Status: Verified
                        </p>
                     </div>
                     <button 
                        onClick={() => onViewChange?.('edit-profile')}
                        className="px-6 lg:px-8 py-2.5 lg:py-3 bg-slate-900 text-white rounded-xl lg:rounded-[1.5rem] font-bold text-sm hover:bg-slate-800 transition-all shadow-lg active:scale-95"
                     >
                        Edit Profile
                     </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 mt-12 lg:mt-16">
                     <div className="p-6 lg:p-10 rounded-[2rem] lg:rounded-[2.5rem] bg-slate-50/50 border border-slate-50">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Personal Details</p>
                        <div className="space-y-6">
                           <div>
                              <p className="text-[10px] text-slate-400 font-black uppercase mb-1">Email Address</p>
                              <p className="text-lg font-bold text-slate-900">{user?.email}</p>
                           </div>

                        </div>
                     </div>
                     <div className="p-10 rounded-[2.5rem] bg-slate-50/50 border border-slate-50">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">Loan Summary</p>
                        <div className="space-y-6">
                           <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-400 font-black uppercase">Active Loans</span>
                              <span className="font-black text-slate-900">{filteredLoans.length}</span>
                           </div>
                           <div className="flex items-center justify-between">
                              <span className="text-[10px] text-slate-400 font-black uppercase">Total Borrowed</span>
                              <span className="font-black text-emerald-600">{formatCurrency(filteredTotalBorrowed, displayCurrency)}</span>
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
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 mb-12">
              <div 
                onClick={() => onViewChange?.('loans')}
                className="stat-card-blue rounded-2xl md:rounded-[2rem] p-6 md:p-8 text-white relative overflow-hidden group hover:scale-[1.02] transition-all duration-500 shadow-lg shadow-blue-100 cursor-pointer"
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-4 md:mb-6">
                    <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-xl md:rounded-2xl flex items-center justify-center backdrop-blur-md">
                      <Banknote className="w-5 h-5 md:w-6 md:h-6 text-white" />
                    </div>
                    <p className="text-white/90 text-[10px] font-bold uppercase tracking-widest">Total Borrowed</p>
                  </div>
                  <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold font-display tracking-tight">{formatCurrency(filteredTotalBorrowed, displayCurrency)}</h3>
                </div>
                <div className="absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-gradient-to-br from-blue-400/20 to-transparent rounded-bl-full opacity-60"></div>
              </div>

              <div 
                onClick={() => onViewChange?.('payments')}
                className="stat-card-green rounded-2xl md:rounded-[2rem] p-6 md:p-8 text-white relative overflow-hidden group hover:scale-[1.02] transition-all duration-500 shadow-lg shadow-emerald-100 cursor-pointer"
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-4 md:mb-6">
                    <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-xl md:rounded-2xl flex items-center justify-center backdrop-blur-md">
                      <TrendingUp className="w-5 h-5 md:w-6 md:h-6 text-white" />
                    </div>
                    <p className="text-white/90 text-[10px] font-bold uppercase tracking-widest">Total Paid</p>
                  </div>
                  <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold font-display tracking-tight">{formatCurrency(filteredTotalPaid, displayCurrency)}</h3>
                </div>
                <div className="absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-gradient-to-br from-emerald-400/20 to-transparent rounded-bl-full opacity-60"></div>
              </div>

              <div 
                onClick={() => onViewChange?.('payments')}
                className="stat-card-indigo rounded-2xl md:rounded-[2rem] p-6 md:p-8 text-white relative overflow-hidden group hover:scale-[1.02] transition-all duration-500 shadow-lg shadow-cyan-100 cursor-pointer"
              >
                <div className="relative z-10">
                  <div className="flex items-center gap-3 mb-4 md:mb-6">
                    <div className="w-10 h-10 md:w-12 md:h-12 bg-white/20 rounded-xl md:rounded-2xl flex items-center justify-center backdrop-blur-md">
                      <Coins className="w-5 h-5 md:w-6 md:h-6 text-white" />
                    </div>
                    <p className="text-white/90 text-[10px] font-bold uppercase tracking-widest">Remaining Balance</p>
                  </div>
                  <h3 className="text-2xl md:text-3xl lg:text-4xl font-bold font-display tracking-tight">{formatCurrency(filteredTotalRemaining, displayCurrency)}</h3>
                </div>
                <div className="absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-gradient-to-br from-cyan-400/20 to-transparent rounded-bl-full opacity-60"></div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 lg:gap-10">
              {/* Main Loan Details (Based on reference image right panel) */}
              <div className="space-y-8">
                {filteredLoans.length === 0 ? (
                  <div className="bg-white rounded-[2rem] lg:rounded-[3rem] p-10 lg:p-16 border border-slate-100 shadow-soft text-center h-full flex flex-col items-center justify-center">
                    <div className="w-16 lg:w-24 h-16 lg:h-24 bg-slate-50 rounded-[1.5rem] lg:rounded-[2.5rem] flex items-center justify-center mb-6 text-slate-200">
                      <Banknote className="w-8 lg:w-12 h-8 lg:h-12" />
                    </div>
                    <p className="text-slate-400 font-bold text-xl">No Active Loans</p>
                  </div>
                ) : (
                  filteredLoans.map((loan) => {
                    const paidAmount = parseFloat(loan.total_amount.toString()) - parseFloat(loan.remaining_balance.toString());
                    const progress = (paidAmount / parseFloat(loan.total_amount.toString())) * 100;

                    return (
                      <div key={loan.id} className="space-y-8">
                        {/* Loan Hero Card */}
                        <div className="bg-emerald-500 rounded-3xl md:rounded-[2.5rem] p-6 md:p-10 text-white relative overflow-hidden shadow-lg shadow-emerald-100 group">
                           <div className="relative z-10 flex justify-between items-start">
                             <div>
                               <p className="text-emerald-100 text-[10px] font-bold uppercase tracking-widest mb-2">My Active Loan</p>
                               <h3 className="text-3xl md:text-5xl font-extrabold font-display tracking-tighter">
                                 {formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)}
                               </h3>
                             </div>
                             <div className="w-12 h-12 md:w-16 md:h-16 bg-white/20 rounded-xl md:rounded-[1.5rem] flex items-center justify-center backdrop-blur-xl group-hover:rotate-12 transition-transform">
                               <TrendingUp className="w-6 h-6 md:w-8 md:h-8 text-white" />
                             </div>
                           </div>
                           
                           {/* Decorative Wavy Graph Pattern */}
                           <div className="absolute bottom-0 left-0 right-0 h-40 opacity-20 pointer-events-none">
                             <svg viewBox="0 0 1440 320" className="w-full h-full preserve-3d">
                               <path fill="#ffffff" fillOpacity="1" d="M0,192L48,176C96,160,192,128,288,138.7C384,149,480,203,576,213.3C672,224,768,192,864,165.3C960,139,1056,117,1152,122.7C1248,128,1344,160,1392,176L1440,192L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"></path>
                             </svg>
                           </div>
                        </div>

                        {/* Progress Panel */}
                        <div className="bg-white rounded-[2.5rem] p-10 border border-slate-50 shadow-soft">
                          <div className="flex justify-between items-center mb-8">
                            <div>
                               <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Loan Amount</p>
                               <p className="text-3xl font-black text-slate-900 mt-1">{formatCurrency(parseFloat(loan.total_amount.toString()), loan.currency)}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Remaining</p>
                              <p className="text-3xl font-black text-emerald-500 mt-1">{ (100 - progress).toFixed(1)}%</p>
                            </div>
                          </div>

                          <div className="space-y-4">
                             <div className="h-4 bg-slate-50 rounded-full overflow-hidden p-1 shadow-inner">
                               <div 
                                 className="h-full bg-emerald-500 rounded-full transition-all duration-[2000ms] shadow-lg shadow-emerald-200"
                                 style={{ width: `${progress}%` }}
                               ></div>
                             </div>
                             <div className="flex justify-between text-[11px] font-bold uppercase tracking-wider">
                               <span className="text-slate-400">Paid: <span className="text-emerald-500">{formatCurrency(paidAmount, loan.currency)}</span></span>
                               <span className="text-slate-400">Balance: <span className="text-slate-900">{formatCurrency(parseFloat(loan.remaining_balance.toString()), loan.currency)}</span></span>
                             </div>
                          </div>
                        </div>

                        {/* Cacking Card from Reference */}
                        <div className="bg-white rounded-[2.5rem] p-8 border border-slate-50 shadow-soft flex items-center gap-6 group hover:translate-x-2 transition-transform">
                          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center">
                            <Banknote className="w-8 h-8" />
                          </div>
                          <div>
                            <h4 className="text-lg font-bold text-slate-900">Security & Tracking</h4>
                            <p className="text-slate-400 text-sm font-medium">Auto-verification enabled for daily reports</p>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Payment Schedule (Right Column) */}
              <div className="space-y-8">
                 <div className="bg-white rounded-[3rem] p-10 border border-slate-50 shadow-soft h-full flex flex-col">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-xl font-bold text-slate-900 font-display">Payment Schedule</h3>
                      <button 
                        onClick={() => {
                          const targetLoan = filteredLoans[0] || loans[0];
                          if (targetLoan) setSelectedLoan(targetLoan);
                          setShowSubmitPayment(true);
                        }}
                        className="bg-emerald-500 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-emerald-100 hover:bg-emerald-600 transition-all active:scale-95"
                      >
                        Submit Payment
                      </button>
                    </div>

                    <div className="flex-1 space-y-6">
                      {filteredLoans.map(loan => (
                        <div key={`sched-${loan.id}`} className="p-8 rounded-[2rem] bg-slate-50/50 border border-slate-50 relative overflow-hidden group">
                           <div className="relative z-10 flex justify-between items-center">
                             <div>
                               <p className="text-lg font-black text-slate-900 capitalize">{loan.payment_frequency} Payment</p>
                               <p className="text-slate-400 text-xs font-bold mt-1">Due Date: {new Date(loan.start_date).toLocaleDateString()}</p>
                             </div>
                             <div className="text-right">
                               <p className="text-3xl font-black text-slate-900 tracking-tighter">{formatCurrency(parseFloat(loan.payment_amount.toString()), loan.currency)}</p>
                               <div className="flex items-center gap-1 justify-end text-emerald-500 mt-1">
                                 <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                                 <span className="text-[10px] font-black uppercase tracking-widest">Active</span>
                               </div>
                             </div>
                           </div>
                        </div>
                      ))}

                      {/* Recent Transactions Table-style list */}
                      <div className="mt-8 border-t border-slate-100 pt-8">
                         <div className="flex items-center justify-between mb-6">
                            <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Recent Payments</p>
                            <button onClick={() => onViewChange('payments')} className="text-xs font-bold text-emerald-500 hover:underline">View All</button>
                         </div>

                         <div className="space-y-5">
                            {filteredPayments.slice(0, 3).map(payment => (
                               <div key={payment.id} className="flex items-center justify-between group">
                                  <div className="flex items-center gap-4">
                                     <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                                       payment.status === 'approved' ? 'bg-emerald-50 text-emerald-500' : 
                                       payment.status === 'rejected' ? 'bg-red-50 text-red-500' : 'bg-amber-50 text-amber-500'
                                     }`}>
                                        <Coins className="w-5 h-5" />
                                     </div>
                                     <div>
                                        <p className="text-sm font-bold text-slate-900">{formatCurrency(parseFloat(payment.amount.toString()), payment.loan.currency)}</p>
                                        <p className="text-[10px] text-slate-400 font-bold mt-1 tracking-tight uppercase">{new Date(payment.payment_date).toLocaleDateString()}</p>
                                     </div>
                                  </div>
                                  {getStatusBadge(payment.status)}
                               </div>
                            ))}
                         </div>
                      </div>
                    </div>
                 </div>
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <Layout 
      title="Borrower Dashboard" 
      activeView={activeView} 
      onViewChange={onViewChange}
      searchTerm={searchTerm}
      onSearch={onSearch}
      searchResults={searchResults}
    >  {renderContent()}

      {/* Celebration Overlay */}
      {showCelebration && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white/95 backdrop-blur-xl rounded-[3rem] p-10 max-w-md w-full shadow-2xl border border-white text-center animate-bounce-subtle pointer-events-auto" style={{ animation: 'fadeInScale 0.5s ease-out' }}>
            <div className="text-7xl mb-4">🌸🌺🌼</div>
            <h2 className="text-3xl font-black text-slate-900 mb-2">Congratulations, {celebrationName}!</h2>
            <p className="text-slate-500 font-medium text-lg mb-6">You've fully repaid your loan! 🎉<br/>That's a huge achievement — well done!</p>
            <div className="text-5xl mb-6">🌷💐🌻</div>
            <button
              onClick={() => setShowCelebration(false)}
              className="bg-gradient-to-r from-emerald-500 to-cyan-500 text-white px-8 py-3 rounded-2xl font-bold shadow-lg shadow-emerald-100 hover:opacity-90 transition-all active:scale-95"
            >
              Thank you! 🎊
            </button>
          </div>
        </div>
      )}

      {showSubmitPayment && selectedLoan && (
        <SubmitPaymentModal
          loan={selectedLoan}
          onClose={() => {
            setShowSubmitPayment(false);
            setSelectedLoan(null);
          }}
          onSuccess={() => {
            setShowSubmitPayment(false);
            setSelectedLoan(null);
            loadPayments();
          }}
        />
      )}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowDeleteModal(false)}></div>
          <div className="bg-white rounded-[3rem] p-12 max-w-md w-full relative z-10 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="w-20 h-20 bg-red-50 rounded-[2rem] flex items-center justify-center mb-8 mx-auto text-red-500">
              <XCircle className="w-10 h-10" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 text-center mb-4">Delete Account?</h3>
            <p className="text-slate-500 text-center mb-8 leading-relaxed">
              This action is permanent and cannot be undone. All your loans and payment history will be erased.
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
