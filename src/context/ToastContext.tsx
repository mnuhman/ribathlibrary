import React, { createContext, useContext, useState, useCallback } from 'react';
import { cls } from '../lib/utils';

interface Toast { id: number; msg: string; type: 'success' | 'error' | 'info' }
interface Ctx { show: (msg: string, type?: Toast['type']) => void; }

const C = createContext<Ctx | null>(null);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((msg: string, type: Toast['type'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <C.Provider value={{ show }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[60] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={cls('rounded-lg px-4 py-3 text-sm shadow-lg text-white',
            t.type === 'success' ? 'bg-green-600' : t.type === 'error' ? 'bg-red-600' : 'bg-slate-800')}>
            {t.msg}
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
export function useToast() {
  const c = useContext(C);
  if (!c) throw new Error('Toast outside provider');
  return c;
}