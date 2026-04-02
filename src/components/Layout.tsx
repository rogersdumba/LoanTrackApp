import React from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useAuth } from '../contexts/AuthContext';
import { SearchResult } from '../types';
import { LayoutDashboard, Users, Banknote, History as HistoryIcon, UserCircle, BarChart3, Settings } from 'lucide-react';

interface LayoutProps {
  children: React.ReactNode;
  title: string;
  activeView?: string;
  onViewChange?: (view: string) => void;
  searchTerm: string;
  onSearch: (term: string) => void;
  searchResults: SearchResult[];
}

export const Layout: React.FC<LayoutProps> = ({ children, title, activeView = 'dashboard', onViewChange, searchTerm, onSearch, searchResults }) => {
  const { user } = useAuth();

  const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', id: 'dashboard' },
    { icon: Users, label: 'Borrowers', id: 'borrowers', hide: user?.role !== 'owner' },
    { icon: Banknote, label: 'Loans', id: 'loans' },
    { icon: HistoryIcon, label: 'Payments', id: 'payments' },
    { icon: BarChart3, label: 'Reports', id: 'reports' },
    { icon: Settings, label: 'Settings', id: 'settings', hideMobile: true },
    { icon: UserCircle, label: 'Profile', id: 'profile' },
  ];

  const mobileNavItems = navItems.filter(item => !item.hide && !item.hideMobile).slice(0, 5); // Limit mobile items

  return (
    <div className="flex min-h-screen bg-[#f8fafc]">
      {/* Sidebar - Desktop */}
      <aside className="hidden lg:flex w-64 flex-col fixed inset-y-0 z-50">
        <Sidebar activeView={activeView} onViewChange={onViewChange} />
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <TopBar 
          title={title} 
          onViewChange={onViewChange} 
          searchTerm={searchTerm}
          onSearch={onSearch}
          searchResults={searchResults}
        />
        <main className="flex-1 p-4 lg:p-8 pt-24 lg:pt-36 pb-24 lg:pb-8"> {/* Adjusted padding for mobile top/bottom bars */}
          <div className="max-w-7xl mx-auto">
            {React.Children.map(children, child => {
              if (React.isValidElement(child)) {
                return React.cloneElement(child as React.ReactElement<any>, { searchTerm });
              }
              return child;
            })}
          </div>
        </main>
        
        {/* Mobile Bottom Navigation */}
        <div className="lg:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-slate-200 z-50 flex items-center justify-around px-2 pb-safe shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.1)]">
          {mobileNavItems.map(item => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onViewChange?.(item.id)}
                className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all ${
                  isActive ? 'text-emerald-500' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <div className={`p-1.5 rounded-xl transition-all ${isActive ? 'bg-emerald-50' : ''}`}>
                  <item.icon className={`w-5 h-5 ${isActive ? 'scale-110' : ''}`} strokeWidth={isActive ? 2.5 : 2} />
                </div>
                <span className={`text-[9px] font-bold tracking-wider uppercase ${isActive ? 'text-emerald-600' : ''}`}>{item.label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  );
};
