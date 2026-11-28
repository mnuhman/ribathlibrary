import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Input, Card } from '../components/ui';
import { BookOpen } from 'lucide-react';

export default function Login() {
  const [u, setU] = useState('chairman');
  const [p, setP] = useState('chairman');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const toast = useToast();
  const nav = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(u, p);
      toast.show('Welcome back', 'success');
      nav('/');
    } catch (err: any) {
      toast.show(err.message || 'Login failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md p-8">
        <div className="text-center mb-6">
          <div className="mx-auto h-12 w-12 rounded-full bg-blue-900 flex items-center justify-center text-white"><BookOpen /></div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">RIBATH Library</h1>
          <p className="text-sm text-slate-500">Sign in to continue</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Username</label>
            <Input value={u} onChange={(e) => setU(e.target.value)} required />
          </div>
          <div>
            <label className="text-sm font-medium text-slate-700">Password</label>
            <Input type="password" value={p} onChange={(e) => setP(e.target.value)} required />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</Button>
        </form>
        <p className="mt-4 text-xs text-slate-500 text-center">Demo: chairman/chairman</p>
      </Card>
    </div>
  );
}