import React from 'react';
import { CortexxLogo } from './CortexxLogo';
import { Lock, Settings, LayoutDashboard, Users, BookOpen, Receipt, Sun, Moon, Award, Layers } from 'lucide-react';

export type NavView = 'dashboard' | 'students' | 'courses' | 'invoices' | 'certificates' | 'phase' | 'youtube' | 'ad-studio';

interface NavbarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  onLockAdmin: () => void;
  onOpenSettings: () => void;
  isLocked: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  onSelectView,
  onLockAdmin,
  onOpenSettings,
  isLocked,
  theme = 'dark',
  onToggleTheme,
}) => {
  // All icons inherit currentColor so icon color always matches the visible font color in both Light & Dark themes
  const navItems: { id: NavView; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
    { id: 'students', label: 'Students', icon: <Users className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
    { id: 'courses', label: 'Courses', icon: <BookOpen className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
    { id: 'invoices', label: 'Invoices', icon: <Receipt className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
    { id: 'certificates', label: 'Certificates', icon: <Award className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
    { id: 'phase', label: 'Phase', icon: <Layers className="w-5 h-5 md:w-3.5 md:h-3.5 text-current" /> },
  ];

  return (
    <>
      {/* Top Header Bar: Executive Royal Cobalt & Slate Palette */}
      <header className={`sticky top-0 z-30 w-full max-w-full backdrop-blur-xl border-b px-3 sm:px-6 lg:px-8 py-3 no-print transition-colors overflow-x-hidden ${
        theme === 'light'
          ? 'bg-white/95 border-b-[#CBD5E1] shadow-[0_2px_14px_rgba(15,23,42,0.06)] text-[#0F172A]'
          : 'bg-[#0B0F19]/95 border-b-[#1E293B] shadow-[0_4px_25px_rgba(0,0,0,0.6)] text-[#F8FAFC]'
      }`}>
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <div
            onClick={() => onSelectView('dashboard')}
            className="cursor-pointer shrink-0 transition-transform active:scale-95"
          >
            <CortexxLogo size="sm" showTagline={false} inverted={theme === 'light'} />
          </div>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-1.5 lg:gap-2">
            {navItems.map(item => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectView(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs lg:text-sm rounded-lg whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#2563EB] text-white font-bold shadow-md shadow-[#2563EB]/25 border border-[#1D4ED8]'
                      : theme === 'light'
                      ? 'text-[#0F172A] hover:text-[#2563EB] hover:bg-[#2563EB]/10 font-bold border border-transparent hover:border-[#2563EB]/25'
                      : 'text-slate-200 hover:text-white hover:bg-[#2563EB]/20 font-semibold border border-transparent hover:border-[#3B82F6]/35'
                  }`}
                >
                  <span className="text-current flex items-center">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle, Admin Lock & Settings */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                aria-label="Toggle visual theme"
                className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[#2563EB] text-white border-[#1D4ED8] hover:bg-[#1D4ED8] shadow-sm'
                    : 'bg-[#111827] text-slate-100 border-[#1E293B] hover:border-[#3B82F6] hover:bg-[#1E293B]'
                }`}
              >
                {theme === 'light' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-current" />
                    <span className="hidden sm:inline font-bold">Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-current" />
                    <span className="hidden sm:inline font-bold">Dark Mode</span>
                  </>
                )}
              </button>
            )}

            {/* Admin Lock Button */}
            <button
              onClick={onLockAdmin}
              title={isLocked ? 'Admin system locked' : 'Lock Admin Access with PIN'}
              className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 text-xs font-bold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLocked
                  ? 'bg-amber-500/15 text-amber-400 border-amber-500/40 hover:bg-amber-500/25'
                  : theme === 'light'
                  ? 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-[#F1F5F9]'
                  : 'bg-[#111827] text-slate-100 border-[#1E293B] hover:border-[#3B82F6] hover:bg-[#1E293B]'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-current" />
              <span className="hidden sm:inline">{isLocked ? 'Locked' : 'Admin Lock'}</span>
            </button>

            {/* System Settings & Cloud Sync Button */}
            <button
              onClick={onOpenSettings}
              title="System Settings & Database Backup"
              aria-label="System Settings"
              className={`flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:border-[#2563EB] hover:text-[#2563EB] hover:bg-[#F1F5F9]'
                  : 'bg-[#111827] text-slate-100 border-[#1E293B] hover:border-[#3B82F6] hover:bg-[#1E293B]'
              }`}
            >
              <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-current" />
              <span className="hidden sm:inline font-bold">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Bottom Sticked Navigation Bar for Mobile View */}
      <nav className={`md:hidden fixed bottom-0 left-0 right-0 z-40 w-full max-w-full backdrop-blur-2xl border-t no-print px-1 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))] transition-colors ${
        theme === 'light'
          ? 'bg-white/95 border-t-[#CBD5E1] text-[#0F172A] shadow-[0_-6px_25px_rgba(15,23,42,0.08)]'
          : 'bg-[#0B0F19]/95 border-t-[#1E293B] text-slate-100 shadow-[0_-8px_32px_rgba(0,0,0,0.7)]'
      }`}>
        <div className="grid grid-cols-6 w-full items-center gap-0.5 max-w-full">
          {navItems.map(item => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectView(item.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl transition-all w-full text-center group cursor-pointer ${
                  isActive
                    ? 'text-white bg-[#2563EB] border border-[#1D4ED8] font-bold shadow-sm'
                    : theme === 'light'
                    ? 'text-[#0F172A] hover:text-[#2563EB] hover:bg-[#2563EB]/10 font-bold'
                    : 'text-slate-200 hover:text-white hover:bg-[#2563EB]/20 font-semibold'
                }`}
              >
                <div className="relative flex items-center justify-center text-current">
                  <span>{item.icon}</span>
                </div>
                <span className={`text-[10px] tracking-tight mt-1 truncate max-w-full block leading-none font-sans ${
                  isActive ? 'text-white font-bold' : 'text-current'
                }`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
