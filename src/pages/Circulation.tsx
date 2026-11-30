import React, { useEffect, useState } from 'react';
import { listStudents, listBooks, listTransactions, issueBook, returnBook, deleteTransaction, getSettings } from '../lib/api';
import type { Student, Book, Transaction, Settings } from '../lib/types';
import { formatCurrency, formatDate, todayISO, addDays } from '../lib/utils';
import { Card, Button, Input, Select, Modal, Table, Badge, Spinner, EmptyState } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { Search, Plus } from 'lucide-react';

export default function Circulation() {
  const [students, setStudents] = useState<Student[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'issued' | 'history'>('issued');
  const [issueModal, setIssueModal] = useState(false);
  const [returnModal, setReturnModal] = useState<Transaction | null>(null);
  const [returnDate, setReturnDate] = useState(todayISO());
  const [form, setForm] = useState({ studentId: '', bookId: '', issueDate: todayISO(), dueDate: '' });
  const [studentQ, setStudentQ] = useState('');
  const [bookQ, setBookQ] = useState('');
  const toast = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const [s, b, t, st] = await Promise.all([listStudents(), listBooks(), listTransactions(), getSettings()]);
      setStudents(s); setBooks(b); setTxns(t); setSettings(st);
      if (!form.dueDate) setForm((f) => ({ ...f, dueDate: addDays(f.issueDate, st.defaultBorrowDays) }));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const studentOptions = students.filter((s) =>
    studentQ ? `${s.name} ${s.edId}`.toLowerCase().includes(studentQ.toLowerCase()) : true
  );

  const openIssue = () => {
    setForm({ studentId: '', bookId: '', issueDate: todayISO(), dueDate: addDays(todayISO(), settings?.defaultBorrowDays || 14) });
    setStudentQ('');
    setBookQ('');
    setIssueModal(true);
  };

  const submitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.studentId || !form.bookId) { toast.show('Select student and book', 'error'); return; }
    const book = books.find((b) => b.id === form.bookId);
    if (!book || book.availableQty <= 0) { toast.show('Book unavailable', 'error'); return; }
    try {
      await issueBook(form.studentId, form.bookId, form.issueDate, form.dueDate);
      toast.show('Book issued', 'success');
      setIssueModal(false);
      load();
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const submitReturn = async () => {
    if (!returnModal) return;
    try {
      const t = await returnBook(returnModal.id, returnDate);
      toast.show(t.fine > 0 ? `Returned with fine ₹${t.fine}` : 'Book returned', t.fine > 0 ? 'info' : 'success');
      setReturnModal(null);
      load();
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const issued = txns.filter((t) => t.status !== 'returned');
  const history = txns.filter((t) => t.status === 'returned');

  const studentName = (id: string) => students.find((s) => s.id === id)?.name || id;
  const bookName = (id: string) => books.find((b) => b.id === id)?.name || id;

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex gap-2">
          <Button variant={tab === 'issued' ? 'primary' : 'secondary'} onClick={() => setTab('issued')}>Currently Issued</Button>
          <Button variant={tab === 'history' ? 'primary' : 'secondary'} onClick={() => setTab('history')}>Return History</Button>
        </div>
        <Button onClick={openIssue}><Plus className="h-4 w-4" /> Issue Book</Button>
      </div>

      <Card>
        {tab === 'issued' ? (
          issued.length === 0 ? <EmptyState text="No issued books" /> : (
            <Table headers={['Student', 'Book', 'Issue Date', 'Due Date', 'Status', 'Action']}>
              {issued.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3">{studentName(t.studentId)}</td>
                  <td className="px-4 py-3">{bookName(t.bookId)}</td>
                  <td className="px-4 py-3">{formatDate(t.issueDate)}</td>
                  <td className="px-4 py-3">{formatDate(t.dueDate)}</td>
                  <td className="px-4 py-3"><Badge color={t.status === 'overdue' ? 'red' : 'amber'}>{t.status}</Badge></td>
                  <td className="px-4 py-3 flex gap-2">
                    <Button size="sm" onClick={() => { setReturnModal(t); setReturnDate(todayISO()); }}>Return</Button>
                    <Button size="sm" variant="danger" onClick={async () => { if (!confirm('Delete this transaction?')) return; try { await deleteTransaction(t.id); toast.show('Deleted', 'success'); load(); } catch (e: any) { toast.show(e.message, 'error'); } }}>Delete</Button>
                  </td>
                </tr>
              ))}
            </Table>
          )
        ) : (
          history.length === 0 ? <EmptyState text="No returns yet" /> : (
            <Table headers={['Student', 'Book', 'Issue Date', 'Return Date', 'Fine', 'Action']}>
              {history.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3">{studentName(t.studentId)}</td>
                  <td className="px-4 py-3">{bookName(t.bookId)}</td>
                  <td className="px-4 py-3">{formatDate(t.issueDate)}</td>
                  <td className="px-4 py-3">{formatDate(t.returnDate)}</td>
                  <td className="px-4 py-3">{formatCurrency(t.fine)}</td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant="danger" onClick={async () => { if (!confirm('Delete this history record?')) return; try { await deleteTransaction(t.id); toast.show('Deleted', 'success'); load(); } catch (e: any) { toast.show(e.message, 'error'); } }}>Delete</Button>
                  </td>
                </tr>
              ))}
            </Table>
          )
        )}
      </Card>

      <Modal open={issueModal} onClose={() => setIssueModal(false)} title="Issue Book"
        footer={<><Button variant="secondary" onClick={() => setIssueModal(false)}>Cancel</Button><Button onClick={submitIssue as any}>Issue</Button></>}>
        <form onSubmit={submitIssue} className="space-y-3">
          <div>
            <label className="text-sm font-medium">Find Student</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input className="pl-9" placeholder="Search by name or ED ID" value={studentQ} onChange={(e) => setStudentQ(e.target.value)} />
            </div>
            <Select className="mt-2" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
              <option value="">Select student</option>
              {studentOptions.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.edId})</option>)}
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium">Find Book</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input className="pl-9" placeholder="Search by name, author, or Book No" value={bookQ} onChange={(e) => setBookQ(e.target.value)} />
            </div>
            <Select className="mt-2" value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })}>
              <option value="">Select book</option>
              {books.filter((b) => b.availableQty > 0 && (bookQ ? `${b.name} ${b.author} ${b.bookNo}`.toLowerCase().includes(bookQ.toLowerCase()) : true)).map((b) => <option key={b.id} value={b.id}>{b.bookNo ? b.bookNo + ' - ' : ''}{b.name} (avail {b.availableQty})</option>)}
            </Select>
          </div>
          <div><label className="text-sm font-medium">Issue Date</label><Input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value, dueDate: addDays(e.target.value, settings?.defaultBorrowDays || 14) })} /></div>
          <div><label className="text-sm font-medium">Due Date</label><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
        </form>
      </Modal>

      <Modal open={!!returnModal} onClose={() => setReturnModal(null)} title="Receive Return"
        footer={<><Button variant="secondary" onClick={() => setReturnModal(null)}>Cancel</Button><Button onClick={submitReturn}>Confirm Return</Button></>}>
        {returnModal && (
          <div className="space-y-3 text-sm">
            <div>Student: {studentName(returnModal.studentId)}</div>
            <div>Book: {bookName(returnModal.bookId)}</div>
            <div>Due: {formatDate(returnModal.dueDate)}</div>
            <div><label className="text-sm font-medium">Return Date</label><Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} /></div>
            {settings && returnDate && returnDate > returnModal.dueDate && (
              <div className="text-red-600">Overdue by {Math.max(0, Math.round((new Date(returnDate + 'T00:00:00').getTime() - new Date(returnModal.dueDate + 'T00:00:00').getTime()) / 86400000))} days → fine {formatCurrency(Math.max(0, Math.round((new Date(returnDate + 'T00:00:00').getTime() - new Date(returnModal.dueDate + 'T00:00:00').getTime()) / 86400000)) * (settings.finePerDay || 0))}</div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}