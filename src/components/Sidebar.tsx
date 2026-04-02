import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { 
  LayoutDashboard, 
  Users, 
  Banknote, 
  History as HistoryIcon, 
  UserCircle, 
  BarChart3,
  Settings
} from 'lucide-react';

export const Sidebar: React.FC<{ activeView?: string; onViewChange?: (view: string) => void }> = ({ activeView = 'dashboard', onViewChange }) => {
  const { user } = useAuth();

  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', id: 'dashboard' },
    { icon: Users, label: 'Borrowers', id: 'borrowers', hide: user?.role !== 'owner' },
    { icon: Banknote, label: 'Loans', id: 'loans' },
    { icon: HistoryIcon, label: 'Payments', id: 'payments' },
    { icon: BarChart3, label: 'Reports', id: 'reports' },
    { icon: Settings, label: 'Settings', id: 'settings' },
    { icon: UserCircle, label: 'Profile', id: 'profile' },
  ];

  return (
    <div className="h-full bg-white border-r border-slate-100 flex flex-col shadow-soft relative z-50">
      <div className="p-8 pb-10">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Logo" className="w-10 h-10 rounded-xl shadow-lg shadow-emerald-100 object-cover" />
          <h1 className="text-xl font-bold bg-gradient-to-r from-slate-900 to-slate-700 bg-clip-text text-transparent font-display tracking-tight">
            LoanTrack<span className="text-emerald-500 font-bold">App</span>
          </h1>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-2">
        {navItems.filter(item => !item.hide).map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onViewChange?.(item.id)}
              className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl transition-all duration-300 group relative ${
                isActive 
                  ? 'sidebar-item-active' 
                  : 'text-slate-400 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <item.icon className={`w-5 h-5 transition-all duration-300 ${isActive ? 'scale-110' : 'group-hover:scale-110 group-hover:text-emerald-500'}`} />
              <span className={`font-semibold text-sm tracking-wide ${isActive ? 'text-white' : ''}`}>
                {item.label}
              </span>
              {isActive && (
                <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-white/30 rounded-l-full blur-[1px]" />
              )}
            </button>
          );
        })}
      </nav>

      <button 
        onClick={() => onViewChange?.('profile')}
        className="p-6 border-t border-slate-50 mt-auto w-full text-left outline-none"
      >
        <div className="bg-slate-50/80 rounded-[2rem] p-4 flex items-center gap-4 border border-white/50 group hover:bg-slate-100 transition-all">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border-2 border-white shadow-soft group-hover:scale-105 transition-transform">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-emerald-50 text-emerald-600 text-xs font-bold uppercase">
                {user?.name?.charAt(0) || 'U'}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{user?.name || 'Admin'}</p>
            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest truncate">{user?.email}</p>
          </div>
        </div>
      </button>
    </div>
  );
};
