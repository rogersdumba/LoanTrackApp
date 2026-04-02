import { Bell, Search, ChevronDown, X, User, Banknote, History as HistoryIcon, ArrowRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationList, useNotifications } from './NotificationCenter';
import { useState, useEffect, useRef } from 'react';
import { SearchResult } from '../types';

interface TopBarProps {
  title: string;
  onViewChange?: (view: string) => void;
  searchTerm?: string;
  onSearch?: (term: string) => void;
  searchResults?: SearchResult[];
}

export const TopBar: React.FC<TopBarProps> = ({ title, onViewChange, searchTerm, onSearch, searchResults = [] }) => {
  const { user } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const { unreadCount } = useNotifications();
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus search input when expanded
  useEffect(() => {
    if (isSearchExpanded && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isSearchExpanded]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
        if (!searchTerm) setIsSearchExpanded(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [searchTerm]);

  const getResultIcon = (type: SearchResult['type']) => {
    switch (type) {
      case 'borrower': return User;
      case 'loan': return Banknote;
      case 'payment': return HistoryIcon;
      default: return Search;
    }
  };

  const getResultColor = (type: SearchResult['type']) => {
    switch (type) {
      case 'borrower': return 'text-blue-500 bg-blue-50';
      case 'loan': return 'text-emerald-500 bg-emerald-50';
      case 'payment': return 'text-orange-500 bg-orange-50';
      default: return 'text-slate-500 bg-slate-50';
    }
  };

  return (
    <header className="h-16 lg:h-24 bg-white/95 backdrop-blur-md border-b border-slate-100 fixed top-0 right-0 left-0 lg:left-64 z-40 transition-all flex items-center">
      <div className="w-full px-4 lg:px-10 flex items-center justify-between gap-2">
        {/* Logo & Title Section */}
        <div className={`flex items-center gap-3 transition-all duration-300 ${isSearchExpanded ? 'w-0 overflow-hidden opacity-0 pointer-events-none md:w-auto md:opacity-100 md:pointer-events-auto' : 'flex-1 min-w-0'}`}>
          <h2 className="text-lg md:text-2xl font-bold text-slate-900 font-display tracking-tight flex items-center gap-2 md:gap-3 shrink-0">
            <img src="/logo.png" alt="Logo" className="w-8 h-8 md:w-10 md:h-10 rounded-xl shadow-lg shadow-emerald-100 object-cover" />
            <span className="truncate hidden sm:block">{title}</span>
            <span className="truncate sm:hidden">{title.split(' ')[0]}</span>
          </h2>
        </div>

        {/* Search Bar Container */}
        <div 
          ref={searchRef}
          className={`relative transition-all duration-300 ease-in-out ${isSearchExpanded ? 'flex-1' : 'w-10 md:flex-1 md:max-w-md'}`}
        >
          {/* Mobile Search Toggle */}
          {!isSearchExpanded && (
            <button 
              onClick={() => setIsSearchExpanded(true)}
              className="md:hidden w-10 h-10 flex items-center justify-center rounded-xl text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 transition-all"
            >
              <Search className="w-5 h-5" />
            </button>
          )}

          {/* Search Input Group */}
          <div className={`items-center relative group/search ${isSearchExpanded ? 'flex' : 'hidden md:flex'}`}>
            <Search className="absolute left-3 md:left-4 w-4 h-4 text-slate-400 group-focus-within/search:text-emerald-500 transition-colors" />
            <input
              ref={inputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => {
                onSearch?.(e.target.value);
                setShowResults(true);
              }}
              onFocus={() => setShowResults(true)}
              onBlur={() => {
                if (!searchTerm) setIsSearchExpanded(false);
              }}
              placeholder="Search..."
              className="bg-slate-50/80 border border-slate-200 rounded-xl md:rounded-[1.25rem] pl-10 md:pl-12 pr-10 md:pr-12 py-2 md:py-3 text-sm w-full focus:ring-4 focus:ring-emerald-500/10 focus:bg-white focus:border-emerald-300 transition-all outline-none text-slate-600 placeholder:text-slate-400 shadow-sm"
            />
            
            <div className="absolute right-2 flex items-center gap-1">
              {searchTerm && (
                <button 
                  onClick={() => {
                    onSearch?.('');
                    setShowResults(false);
                    inputRef.current?.focus();
                  }}
                  className="p-1.5 text-slate-400 hover:text-emerald-500 transition-colors"
                  title="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {isSearchExpanded && !searchTerm && (
                 <button 
                  onClick={() => setIsSearchExpanded(false)}
                  className="md:hidden p-1.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Search Results Dropdown */}
            {showResults && searchTerm && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-slate-100 shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 max-h-[70vh] md:max-h-[400px] overflow-y-auto z-50">
                <div className="p-3 border-b border-slate-50 bg-slate-50/50">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Matching Results</p>
                </div>
                <div className="p-2">
                  {searchResults.map((result) => {
                    const Icon = getResultIcon(result.type);
                    const colorClasses = getResultColor(result.type);
                    return (
                      <button
                        key={result.id}
                        onClick={() => {
                          result.metadata?.onClick?.();
                          setShowResults(false);
                          setIsSearchExpanded(false);
                        }}
                        className="w-full flex items-center gap-3 md:gap-4 p-3 rounded-xl hover:bg-slate-50 transition-all group/item text-left outline-none"
                      >
                        <div className={`w-9 h-9 md:w-10 md:h-10 rounded-lg flex items-center justify-center shrink-0 ${colorClasses} transition-transform group-hover/item:scale-110`}>
                          <Icon className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-slate-900 group-hover/item:text-emerald-600 transition-colors truncate">{result.title}</p>
                          <p className="text-[10px] md:text-xs text-slate-400 truncate mt-0.5">{result.subtitle}</p>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-300 opacity-0 group-hover/item:opacity-100 group-hover/item:translate-x-1 transition-all shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons Section */}
        <div className={`flex items-center gap-2 lg:gap-8 ${isSearchExpanded ? 'hidden md:flex' : 'flex'}`}>
          <div className="relative">
            <button 
              onClick={() => setShowNotifications(!showNotifications)}
              className={`relative p-2.5 rounded-xl transition-all group/bell ${showNotifications ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-100' : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'}`}
            >
              {showNotifications ? <X className="w-5 h-5 md:w-6 md:h-6" /> : <Bell className="w-5 h-5 md:w-6 md:h-6" />}
              {!showNotifications && unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] bg-red-500 border-2 border-white rounded-full flex items-center justify-center text-[9px] font-bold text-white px-1 shadow-sm group-hover:scale-110 transition-transform">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div 
                className="fixed inset-0 z-50 md:absolute md:inset-auto md:right-0 md:mt-4 md:w-96 md:animate-in md:fade-in md:slide-in-from-top-4 duration-300"
                onClick={() => setShowNotifications(false)}
              >
                <div 
                  className="w-full h-full flex flex-col md:block"
                  onClick={e => e.stopPropagation()}
                >
                  <NotificationList onClose={() => setShowNotifications(false)} />
                </div>
              </div>
            )}
          </div>

          <div className="h-8 w-[1px] bg-slate-100 hidden sm:block"></div>

          <button 
            onClick={() => onViewChange?.('profile')}
            className="flex items-center gap-3 group cursor-pointer pl-1 outline-none"
          >
            <div className="hidden lg:block text-right">
              <div className="flex items-center gap-1 justify-end">
                <span className="text-sm font-bold text-slate-900">{user?.name || 'Admin'}</span>
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:translate-y-0.5 transition-transform" />
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">{user?.role || 'Administrator'}</p>
            </div>
            <div className="w-9 h-9 md:w-11 md:h-11 rounded-xl border-2 border-white shadow-soft overflow-hidden group-hover:scale-105 transition-transform flex-shrink-0">
              {user?.avatar_url ? (
                <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 font-bold text-sm">
                  {user?.name?.charAt(0) || 'A'}
                </div>
              )}
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
