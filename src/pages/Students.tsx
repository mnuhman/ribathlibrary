import React, { useEffect, useState } from 'react';
import { listStudents, addStudent, updateStudent, deleteStudent, listTransactions, listFines, listBooks, deleteTransaction } from '../lib/api';
import type { Student, Transaction, Fine, Book } from '../lib/types';
import { formatCurrency, formatDate } from '../lib/utils';
import { Card, Button, Input, Modal, Table, Badge, Spinner, EmptyState, Pagination } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { Plus, Search, Pencil, Trash2, Eye } from 'lucide-react';

const PAGE = 100;

export default function Students() {
  const [students, setStudents] = useState<Student[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [fines, setFines] = useState<Fine[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ open: boolean; editing?: Student }>({ open: false });
  const [view, setView] = useState<Student | null>(null);
  const [form, setForm] = useState({ name: '', batch: '', edId: '' });
  const toast = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const [s, t, f, b] = await Promise.all([listStudents(), listTransactions(), listFines(), listBooks()]);
      setStudents(s); setTxns(t); setFines(f); setBooks(b);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const filtered = students.filter((s) =>
    `${s.name} ${s.batch} ${s.edId}`.toLowerCase().includes(q.toLowerCase()));
  const sorted = [...filtered].sort((a, b) => {
    const na = parseInt(String(a.edId).trim(), 10);
    const nb = parseInt(String(b.edId).trim(), 10);
    const aNum = isNaN(na) ? null : na;
    const bNum = isNaN(nb) ? null : nb;
    if (aNum === null && bNum === null) return String(a.edId).localeCompare(String(b.edId));
    if (aNum === null) return 1;
    if (bNum === null) return -1;
    if (aNum !== bNum) return aNum - bNum;
    return String(a.edId).localeCompare(String(b.edId));
  });
  const paged = sorted.slice((page - 1) * PAGE, page * PAGE);

  const borrowedCount = (id: string) => txns.filter((t) => t.studentId === id && t.status !== 'returned').length;
  const pendingFine = (id: string) => fines.filter((f) => f.studentId === id && !f.paid).reduce((a, f) => a + f.amount, 0);

  const openAdd = () => { setForm({ name: '', batch: '', edId: '' }); setModal({ open: true }); };
  const openEdit = (s: Student) => { setForm({ name: s.name, batch: s.batch, edId: s.edId }); setModal({ open: true, editing: s }); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const edId = form.edId.trim();
    if (!/^[0-9]+$/.test(edId) || Number(edId) <= 0) {
      toast.show('Student ID must be a positive number', 'error');
      return;
    }
    form.edId = edId;
    try {
      if (modal.editing) {
        await updateStudent(modal.editing.id, form);
        toast.show('Student updated', 'success');
      } else {
        await addStudent(form);
        toast.show('Student added', 'success');
      }
      setModal({ open: false });
      load();
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const remove = async (s: Student) => {
    if (!confirm(`Delete ${s.name}?`)) return;
    try { await deleteStudent(s.id); toast.show('Student deleted', 'success'); load(); }
    catch (err: any) { toast.show(err.message, 'error'); }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search students..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Student</Button>
      </div>

      <Card>
        {paged.length === 0 ? <EmptyState text="No students found" /> : (
          <Table headers={['Name', 'Batch', 'ED ID', 'Borrowed', 'Pending Fines', 'Actions']}>
            {paged.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3 font-medium">{s.name}</td>
                <td className="px-4 py-3">{s.batch}</td>
                <td className="px-4 py-3">{s.edId}</td>
                <td className="px-4 py-3">{borrowedCount(s.id)}</td>
                <td className="px-4 py-3">{formatCurrency(pendingFine(s.id))}</td>
                <td className="px-4 py-3 flex gap-2">
                  <button onClick={() => setView(s)} className="text-blue-700 hover:text-blue-900"><Eye className="h-4 w-4" /></button>
                  <button onClick={() => openEdit(s)} className="text-slate-600 hover:text-slate-900"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => remove(s)} className="text-red-600 hover:text-red-800"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} total={filtered.length} pageSize={PAGE} onChange={setPage} />
      </Card>

      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.editing ? 'Edit Student' : 'Add Student'}
        footer={<><Button variant="secondary" onClick={() => setModal({ open: false })}>Cancel</Button><Button onClick={submit as any}>Save</Button></>}>
        <form onSubmit={submit} className="space-y-3">
          <div><label className="text-sm font-medium">Student Name</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">Batch</label><Input value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">ED ID</label><Input value={form.edId} onChange={(e) => setForm({ ...form, edId: e.target.value })} required /></div>
        </form>
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title="Student Details">
        {view && (
          <div className="space-y-3 text-sm">
            <div><span className="font-medium">Name:</span> {view.name}</div>
            <div><span className="font-medium">Batch:</span> {view.batch}</div>
            <div><span className="font-medium">ED ID:</span> {view.edId}</div>
            <div><span className="font-medium">Borrowed books:</span> {borrowedCount(view.id)}</div>
            <div><span className="font-medium">Pending fines:</span> {formatCurrency(pendingFine(view.id))}</div>
            <div className="mt-3">
              <h4 className="font-medium mb-2">Borrowing history</h4>
              {txns.filter((t) => t.studentId === view.id).length === 0 ? (
                <p className="text-slate-500">None</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="py-1 pr-3">Book</th>
                        <th className="py-1 pr-3">Issue</th>
                        <th className="py-1 pr-3">Due</th>
                        <th className="py-1 pr-3">Return</th>
                        <th className="py-1 pr-3">Status</th>
                        <th className="py-1 pr-3">Fine</th>
                        <th className="py-1 pr-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {txns.filter((t) => t.studentId === view.id).map((t) => {
                        const book = books.find((b) => b.id === t.bookId);
                        return (
                          <tr key={t.id}>
                            <td className="py-1 pr-3">{book?.name || t.bookId}</td>
                            <td className="py-1 pr-3">{formatDate(t.issueDate)}</td>
                            <td className="py-1 pr-3">{formatDate(t.dueDate)}</td>
                            <td className="py-1 pr-3">{formatDate(t.returnDate)}</td>
                            <td className="py-1 pr-3">
                              <Badge color={t.status === 'returned' ? 'green' : t.status === 'overdue' ? 'red' : 'amber'}>{t.status}</Badge>
                            </td>
                            <td className="py-1 pr-3">{formatCurrency(t.fine)}</td>
                            <td className="py-1 pr-3">
                              <button className="text-red-600 hover:text-red-800 text-xs" onClick={async () => { if (!confirm('Delete this history record?')) return; try { await deleteTransaction(t.id); toast.show('Deleted', 'success'); load(); setView(null); } catch (e: any) { toast.show(e.message, 'error'); } }}>Delete</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}