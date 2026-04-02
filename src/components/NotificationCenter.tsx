import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  CheckCircle2 as CheckCircleIcon, 
  XCircle as XCircleIcon, 
  Clock, 
  Trash2, 
  UserPlus, 
  Banknote,
  ChevronDown
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

export type Notification = {
  id: string;
  type: 'payment_submitted' | 'payment_approved' | 'payment_rejected' | 'loan_created' | 'connection_established';
  title: string;
  message: string;
  time: string;
  read: boolean;
};

export const NotificationCenter: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { unreadCount } = useNotifications();

  return (
    <div className="relative">
      <button 
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        className="relative p-3 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-2xl transition-all group/bell"
      >
        <Bell className="w-6 h-6" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] bg-red-500 border-2 border-white rounded-full flex items-center justify-center text-[10px] font-bold text-white px-1 shadow-sm group-hover:scale-110 transition-transform">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-[-1rem] sm:right-0 mt-4 w-[calc(100vw-2rem)] sm:w-80 md:w-96 z-50">
          <NotificationList />
        </div>
      )}
    </div>
  );
};

export const NotificationList: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { notifications, unreadCount, markAllAsRead, deleteNotification, clearAllNotifications } = useNotifications();

  const getIcon = (type: string) => {
    switch (type) {
      case 'payment_approved': return <CheckCircleIcon className="w-5 h-5" />;
      case 'payment_rejected': return <XCircleIcon className="w-5 h-5" />;
      case 'payment_submitted': return <Clock className="w-5 h-5" />;
      case 'loan_created': return <Banknote className="w-5 h-5" />;
      case 'connection_established': return <UserPlus className="w-5 h-5" />;
      default: return <Bell className="w-5 h-5" />;
    }
  };

  const getIconColors = (type: string) => {
    switch (type) {
      case 'payment_approved':
      case 'connection_established':
        return 'bg-emerald-100 text-emerald-600';
      case 'payment_rejected':
        return 'bg-rose-100 text-rose-600';
      case 'payment_submitted':
        return 'bg-blue-100 text-blue-600';
      case 'loan_created':
        return 'bg-indigo-100 text-indigo-600';
      default:
        return 'bg-slate-100 text-slate-500';
    }
  };

  return (
    <div className="bg-white md:rounded-[2rem] shadow-premium border-l md:border border-slate-100 overflow-hidden h-full md:h-auto flex flex-col md:block animate-in md:fade-in slide-in-from-right md:slide-in-from-top-4 duration-300">
      <div className="p-6 border-b border-slate-50 flex items-center justify-between bg-white sticky top-0 z-10">
        <div className="flex items-center gap-3">
           {onClose && (
            <button onClick={onClose} className="md:hidden p-2 -ml-2 text-slate-400 hover:text-slate-600 transition-colors">
              <ChevronDown className="w-5 h-5 rotate-90" />
            </button>
          )}
          <h3 className="text-lg font-bold text-slate-900 font-display flex items-center gap-2">
            <span>🔔</span>
            <span className="hidden xs:inline">Recent Activity</span>
            <span className="xs:hidden">Activity</span>
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {notifications.length > 0 && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                if (confirm('Are you sure you want to delete all notifications?')) {
                  clearAllNotifications();
                }
              }}
              className="group flex items-center gap-1.5 text-[10px] font-black text-rose-600 hover:text-rose-700 bg-rose-50 px-2.5 py-1.5 rounded-lg uppercase tracking-wider transition-colors"
            >
              <Trash2 className="w-3 h-3 group-hover:scale-110 transition-transform" />
              <span className="hidden sm:inline">Clear All</span>
              <span className="sm:hidden">Clear</span>
            </button>
          )}
          {unreadCount > 0 && (
            <span className="bg-emerald-100 text-emerald-600 text-[10px] font-black px-2 py-0.5 rounded-full uppercase shrink-0">
              {unreadCount} New
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 overscroll-contain">
        {notifications.length === 0 ? (
          <div className="py-24 md:py-12 text-center">
            <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-200">
              <Bell className="w-8 h-8" />
            </div>
            <p className="text-slate-400 font-bold">All caught up!</p>
            <p className="text-slate-300 text-xs mt-1">No new activity to show</p>
          </div>
        ) : (
          notifications.map((n) => (
            <div key={n.id} className={`p-4 rounded-2xl border ${n.read ? 'bg-white border-slate-50' : 'bg-slate-50 border-emerald-50'} flex gap-4 transition-all hover:border-emerald-100 relative group/item`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${getIconColors(n.type)}`}>
                {getIcon(n.type)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <p className="text-sm font-bold text-slate-900 truncate pr-6">{n.title}</p>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteNotification(n.id);
                    }}
                    className="absolute top-4 right-4 p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover/item:opacity-100 transition-all"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 line-clamp-3 mt-0.5 leading-relaxed">{n.message}</p>
                <div className="flex items-center justify-between mt-3">
                  <p className="text-[10px] text-slate-300 font-bold uppercase tracking-wider">
                    {new Date(n.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  {!n.read && <span className="flex items-center gap-1">
                    <span className="text-[10px] text-emerald-500 font-black uppercase tracking-tighter">New</span>
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                  </span>}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 text-center mt-auto md:mt-0">
        <button 
          onClick={() => {
            markAllAsRead();
            if (window.innerWidth < 768) onClose?.();
          }}
          className="w-full md:w-auto text-xs font-black text-slate-400 hover:text-emerald-500 transition-colors uppercase tracking-widest py-2"
        >
          Mark All as Read
        </button>
      </div>
    </div>
  );
};

export const useNotifications = () => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;

      const formattedNotifs: Notification[] = data.map(n => ({
        id: n.id,
        type: n.type as any,
        title: n.title,
        message: n.message,
        time: n.created_at,
        read: n.read
      }));

      setNotifications(formattedNotifs);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    
    // Subscribe to new notifications for this user
    const channel = supabase
      .channel(`notifications-${user.id}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        const newNotif: Notification = {
          id: payload.new.id,
          type: payload.new.type,
          title: payload.new.title,
          message: payload.new.message,
          time: payload.new.created_at,
          read: payload.new.read
        };
        setNotifications(prev => [newNotif, ...prev].slice(0, 20));
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        setNotifications(prev => prev.map(n => 
          n.id === payload.new.id ? { ...n, read: payload.new.read } : n
        ));
      })
      .on('postgres_changes', {
        event: 'DELETE',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${user.id}`
      }, (payload) => {
        setNotifications(prev => prev.filter(n => n.id !== payload.old.id));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const markAllAsRead = async () => {
    if (!user || notifications.filter(n => !n.read).length === 0) return;
    
    // Optimistic update
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', user.id)
        .eq('read', false);

      if (error) throw error;
    } catch (err) {
      console.error('Error marking notifications as read:', err);
      fetchNotifications();
    }
  };

  const deleteNotification = async (id: string) => {
    // Optimistic update
    setNotifications(prev => prev.filter(n => n.id !== id));

    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Error deleting notification:', err);
      fetchNotifications();
    }
  };

  const clearAllNotifications = async () => {
    if (!user) return;
    // Optimistic update
    setNotifications([]);

    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('user_id', user.id);

      if (error) throw error;
    } catch (err) {
      console.error('Error clearing all notifications:', err);
      fetchNotifications();
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  return { 
    notifications, 
    unreadCount, 
    markAllAsRead, 
    deleteNotification, 
    clearAllNotifications 
  };
};
