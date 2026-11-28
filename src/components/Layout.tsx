import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { cls } from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { LayoutDashboard, Users, BookOpen, Repeat, Settings, FileText, DollarSign, LogOut, Menu, X } from 'lucide-react';

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/students', label: 'Students', icon: Users },
  { to: '/books', label: 'Books', icon: BookOpen },
  { to: '/circulation', label: 'Circulation', icon: Repeat },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/fines', label: 'Fines', icon: DollarSign },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  const loc = useLocation();
  const navg = useNavigate();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-full">
      {/* sidebar */}
      <aside className={cls('fixed inset-y-0 left-0 z-40 w-64 transform bg-blue-950 text-white transition-transform md:static md:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex h-16 items-center justify-between px-5 border-b border-blue-900">
          <div className="flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-blue-300" />
            <span className="font-bold text-lg">RIBATH</span>
          </div>
          <button className="md:hidden" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
        </div>
        <nav className="p-3 space-y-1">
          {nav.map((n) => {
            const active = loc.pathname === n.to;
            const Icon = n.icon;
            return (
              <Link key={n.to} to={n.to} onClick={() => setOpen(false)}
                className={cls('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                  active ? 'bg-blue-800 text-white' : 'text-blue-100 hover:bg-blue-900')}>
                <Icon className="h-5 w-5" /> {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-blue-900">
          <div className="text-xs text-blue-300 mb-2">{user?.name} ({user?.role})</div>
          <button onClick={() => { logout(); navg('/login'); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-blue-100 hover:bg-blue-900">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-200 bg-white flex items-center px-4 md:px-6">
          <button className="md:hidden mr-3" onClick={() => setOpen(true)}><Menu className="h-6 w-6" /></button>
          <h1 className="text-lg font-semibold text-slate-900">{nav.find((n) => n.to === loc.pathname)?.label || 'RIBATH Library'}</h1>
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">{children}</main>
      </div>
    </div>
  );
}