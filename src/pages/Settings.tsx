import React, { useEffect, useState } from 'react';
import { listCategories, addCategory, updateCategory, deleteCategory, getSettings, saveSettings, deleteAllStudents, deleteAllBooks } from '../lib/api';
import type { Category, Settings } from '../lib/types';
import { getConfig, setConfig } from '../lib/api';
import { Card, Button, Input, Modal, Table, Spinner, EmptyState } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2 } from 'lucide-react';

export default function Settings() {
  const [cats, setCats] = useState<Category[]>([]);
  const [settings, setSettings] = useState<Settings>({ libraryName: '', finePerDay: 0, defaultBorrowDays: 14, currency: '₹' });
  const [loading, setLoading] = useState(true);
  const [catModal, setCatModal] = useState<{ open: boolean; editing?: Category }>({ open: false });
  const [catName, setCatName] = useState('');
  const [config, setCfgState] = useState(getConfig());
  const toast = useToast();
  const nav = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const [c, s] = await Promise.all([listCategories(), getSettings()]);
      setCats(c); setSettings(s);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const saveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) { toast.show('Category name required', 'error'); return; }
    try {
      if (catModal.editing) {
        await updateCategory(catModal.editing.id, catName);
        toast.show('Category updated', 'success');
      } else {
        await addCategory(catName);
        toast.show('Category added', 'success');
      }
      setCatModal({ open: false });
      load();
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const removeCat = async (c: Category) => {
    if (!confirm(`Delete ${c.name}?`)) return;
    try { await deleteCategory(c.id); toast.show('Category deleted', 'success'); load(); }
    catch (err: any) { toast.show(err.message, 'error'); }
  };

  const saveSettingsForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const s = await saveSettings(settings);
      setSettings(s);
      toast.show('Settings saved', 'success');
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const saveConfig = () => {
    setConfig(config);
    if (config.mode === 'remote') {
      setConfig({ user: null, token: '' });
      toast.show('Switched to remote mode. Please sign in again.', 'info');
      nav('/login');
    } else {
      toast.show('Connection settings saved.', 'info');
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-6">
      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold">Book Categories</div>
        <div className="p-4">
          <Button onClick={() => { setCatName(''); setCatModal({ open: true }); }}><Plus className="h-4 w-4" /> Add Category</Button>
        </div>
        {cats.length === 0 ? <EmptyState text="No categories" /> : (
          <Table headers={['Name', 'Actions']}>
            {cats.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3">{c.name}</td>
                <td className="px-4 py-3 flex gap-2">
                  <button onClick={() => { setCatName(c.name); setCatModal({ open: true, editing: c }); }} className="text-slate-600"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => removeCat(c)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold">Library Settings</div>
        <form onSubmit={saveSettingsForm} className="p-4 space-y-3 max-w-md">
          <div><label className="text-sm font-medium">Library Name</label><Input value={settings.libraryName} onChange={(e) => setSettings({ ...settings, libraryName: e.target.value })} /></div>
          <div><label className="text-sm font-medium">Fine Per Day (₹)</label><Input type="number" step="0.01" value={settings.finePerDay} onChange={(e) => setSettings({ ...settings, finePerDay: Number(e.target.value) })} /></div>
          <div><label className="text-sm font-medium">Default Borrowing Period (days)</label><Input type="number" value={settings.defaultBorrowDays} onChange={(e) => setSettings({ ...settings, defaultBorrowDays: Number(e.target.value) })} /></div>
          <div><label className="text-sm font-medium">Currency</label><Input value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} /></div>
          <Button type="submit">Save Settings</Button>
        </form>
      </Card>

      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold">Backend Connection (Google Apps Script)</div>
        <div className="p-4 space-y-3 max-w-xl">
          <div>
            <label className="text-sm font-medium">Mode</label>
            <select className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" value={config.mode} onChange={(e) => setCfgState({ ...config, mode: e.target.value as any })}>
              <option value="demo">Demo (local storage)</option>
              <option value="remote">Remote (Google Apps Script)</option>
            </select>
          </div>
          <div><label className="text-sm font-medium">Apps Script Web App URL</label><Input value={config.gasUrl} onChange={(e) => setCfgState({ ...config, gasUrl: e.target.value })} placeholder="https://script.google.com/macros/s/.../exec" /></div>
          <div><label className="text-sm font-medium">Session Token</label><Input value={config.token} onChange={(e) => setCfgState({ ...config, token: e.target.value })} placeholder="auto-filled after login" /></div>
          <Button onClick={saveConfig}>Save Connection</Button>
          <p className="text-xs text-slate-500">In demo mode, data is stored in your browser. Switch to remote after deploying the Apps Script backend and signing in.</p>
        </div>
      </Card>

      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold text-red-700">Danger Zone</div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Delete All Students</div>
              <div className="text-xs text-slate-500">Removes all student records. Blocked if active borrows exist.</div>
            </div>
            <Button variant="danger" onClick={async () => {
              if (!confirm('Delete ALL students? This cannot be undone.')) return;
              if (!confirm('Are you absolutely sure?')) return;
              try { const r = await deleteAllStudents(); toast.show(`Deleted ${r.deleted} students`, 'success'); load(); } catch (e: any) { toast.show(e.message, 'error'); }
            }}>Delete All Students</Button>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Delete All Books</div>
              <div className="text-xs text-slate-500">Removes all book records. Blocked if active issues exist.</div>
            </div>
            <Button variant="danger" onClick={async () => {
              if (!confirm('Delete ALL books? This cannot be undone.')) return;
              if (!confirm('Are you absolutely sure?')) return;
              try { const r = await deleteAllBooks(); toast.show(`Deleted ${r.deleted} books`, 'success'); load(); } catch (e: any) { toast.show(e.message, 'error'); }
            }}>Delete All Books</Button>
          </div>
        </div>
      </Card>

      <Modal open={catModal.open} onClose={() => setCatModal({ open: false })} title={catModal.editing ? 'Edit Category' : 'Add Category'}
        footer={<><Button variant="secondary" onClick={() => setCatModal({ open: false })}>Cancel</Button><Button onClick={saveCat as any}>Save</Button></>}>
        <form onSubmit={saveCat} className="space-y-3">
          <div><label className="text-sm font-medium">Category Name</label><Input value={catName} onChange={(e) => setCatName(e.target.value)} required /></div>
        </form>
      </Modal>
    </div>
  );
}