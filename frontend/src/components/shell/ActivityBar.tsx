import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Zap,
  ShieldAlert,
  History,
  BookOpen,
  Cpu,
  Shield,
} from 'lucide-react';

interface ActivityBarProps {
  isBackendHealthy: boolean;
}

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { to: '/simulate', label: 'Simulate', icon: Zap },
  { to: '/investigate', label: 'Investigate', icon: ShieldAlert },
  { to: '/history', label: 'History', icon: History },
  { to: '/knowledge', label: 'Knowledge', icon: BookOpen },
  { to: '/system', label: 'System', icon: Cpu },
];

export const ActivityBar: React.FC<ActivityBarProps> = ({ isBackendHealthy }) => {
  return (
    <aside className="group w-14 hover:w-48 bg-zinc-950 border-r border-zinc-850 flex flex-col justify-between py-4 select-none shrink-0 z-30 transition-all duration-200 overflow-hidden">
      {/* Top: Brand Mark & Navigation */}
      <div className="flex flex-col gap-5 w-full px-2">
        <NavLink
          to="/investigate"
          className="h-10 rounded-lg border border-zinc-800 bg-zinc-900/80 flex items-center gap-3 px-2.5 text-zinc-300 hover:text-white hover:border-zinc-700 transition-colors overflow-hidden whitespace-nowrap"
          title="Sentinel"
        >
          <Shield className="w-5 h-5 text-zinc-200 shrink-0" />
          <span className="text-sm font-semibold tracking-wide text-zinc-100 opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
            Sentinel
          </span>
        </NavLink>

        {/* Navigation Items */}
        <nav className="flex flex-col gap-1.5 w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `h-10 rounded-lg flex items-center gap-3 px-2.5 transition-colors relative overflow-hidden whitespace-nowrap ${
                    isActive
                      ? 'bg-zinc-800 text-white font-medium'
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
                  }`
                }
                title={item.label}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-blue-500 rounded-r" />
                    )}
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="text-sm opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom: Connection Indicator */}
      <div className="flex items-center px-4 pb-1 overflow-hidden whitespace-nowrap">
        <NavLink
          to="/system"
          className="flex items-center gap-3 text-xs text-zinc-500 hover:text-zinc-300 transition-colors whitespace-nowrap"
          title={isBackendHealthy ? 'API Connected' : 'API Offline'}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isBackendHealthy ? 'bg-emerald-500' : 'bg-rose-500'
            }`}
          />
          <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
            {isBackendHealthy ? 'API Connected' : 'API Offline'}
          </span>
        </NavLink>
      </div>
    </aside>
  );
};
