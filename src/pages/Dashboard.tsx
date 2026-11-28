import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDashboard } from '../lib/api';
import type { DashboardStats } from '../lib/types';
import { formatCurrency, formatDate } from '../lib/utils';
import { Card, Spinner } from '../components/ui';
import { Users, BookOpen, BookCheck, AlertTriangle, DollarSign, Clock, Plus, ArrowRightLeft } from 'lucide-react';

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const nav = useNavigate();

  const load = async () => {
    setLoading(true);
    try { setStats(await getDashboard()); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  if (loading || !stats) return <div className="flex justify-center py-20"><Spinner /></div>;

  const cards = [
    { label: 'Total Students', value: stats.totalStudents, icon: Users, color: 'text-blue-900' },
    { label: 'Total Books', value: stats.totalBooks, icon: BookOpen, color: 'text-indigo-700' },
    { label: 'Available Books', value: stats.availableBooks, icon: BookCheck, color: 'text-green-700' },
    { label: 'Currently Borrowed', value: stats.borrowedBooks, icon: ArrowRightLeft, color: 'text-amber-700' },
    { label: 'Overdue Books', value: stats.overdueBooks, icon: AlertTriangle, color: 'text-red-700' },
    { label: 'Fines Collected', value: formatCurrency(stats.totalFinesCollected), icon: DollarSign, color: 'text-emerald-700' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label} className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">{c.label}</p>
                  <p className={`text-xl font-bold mt-1 ${c.color}`}>{c.value}</p>
                </div>
                <Icon className={`h-6 w-6 ${c.color} opacity-60`} />
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="p-4 border-b border-slate-100 font-semibold">Quick Actions</div>
          <div className="p-4 grid grid-cols-2 gap-3">
            <button onClick={() => nav('/students')} className="rounded-lg border border-slate-200 p-4 text-left hover:bg-slate-50">
              <Plus className="h-5 w-5 text-blue-900 mb-1" /><div className="text-sm font-medium">Add Student</div>
            </button>
            <button onClick={() => nav('/books')} className="rounded-lg border border-slate-200 p-4 text-left hover:bg-slate-50">
              <Plus className="h-5 w-5 text-blue-900 mb-1" /><div className="text-sm font-medium">Add Book</div>
            </button>
            <button onClick={() => nav('/circulation')} className="rounded-lg border border-slate-200 p-4 text-left hover:bg-slate-50">
              <ArrowRightLeft className="h-5 w-5 text-blue-900 mb-1" /><div className="text-sm font-medium">Issue Book</div>
            </button>
            <button onClick={() => nav('/circulation')} className="rounded-lg border border-slate-200 p-4 text-left hover:bg-slate-50">
              <Clock className="h-5 w-5 text-blue-900 mb-1" /><div className="text-sm font-medium">Receive Return</div>
            </button>
          </div>
        </Card>
        <Card>
          <div className="p-4 border-b border-slate-100 font-semibold">Pending Fines</div>
          <div className="p-6 text-center">
            <div className="text-3xl font-bold text-red-700">{formatCurrency(stats.pendingFines)}</div>
            <p className="text-sm text-slate-500 mt-1">Outstanding fines</p>
          </div>
        </Card>
      </div>

      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold">Recent Activities</div>
        {stats.recentActivities.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No recent activity</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {stats.recentActivities.map((a) => (
              <li key={a.id} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-slate-800">{a.action}</div>
                  <div className="text-xs text-slate-500">{a.details}</div>
                </div>
                <div className="text-xs text-slate-400">{formatDate(a.timestamp.slice(0, 10))}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}