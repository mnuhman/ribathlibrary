import React, { useEffect, useState } from 'react';
import { listFines, listFinePayments, listStudents, listBooks, listTransactions, collectFinePayment, getPaymentReceipt } from '../lib/api';
import type { Fine, Student, Book, Transaction } from '../lib/types';
import { formatCurrency, formatDate, todayISO } from '../lib/utils';
import { Card, Button, Input, Select, Modal, Table, Badge, Spinner, EmptyState } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { DollarSign, Receipt, Search } from 'lucide-react';

export default function Fines() {
  const [fines, setFines] = useState<Fine[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  // settings not needed here
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [q, setQ] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [collectFine, setCollectFine] = useState<any>(null);
  const [collectForm, setCollectForm] = useState({ amount: '', method: 'Cash', date: todayISO(), reference: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);
  const toast = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const [f, p, s, b, t] = await Promise.all([
        listFines(), listFinePayments({}), listStudents(), listBooks(), listTransactions(),
      ]);
      setFines(f); setPayments(p); setStudents(s); setBooks(b); setTxns(t);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const studentName = (id: string) => students.find((s) => s.id === id)?.name || id;
  const studentEd = (id: string) => students.find((s) => s.id === id)?.edId || '';
  const bookName = (fid: string) => {
    const f = fines.find((x) => x.id === fid);
    const t = txns.find((x) => x.id === f?.transactionId);
    return books.find((b) => b.id === t?.bookId)?.name || '';
  };

  const paymentsFor = (fineId: string) => payments.filter((p) => p.fineId === fineId);
  const paidFor = (fineId: string) => paymentsFor(fineId).reduce((a, p) => a + Number(p.amount || 0), 0);
  const remainingFor = (fine: Fine) => {
    const paid = paidFor(fine.id);
    // migrated: if paid boolean true and no payments, treat as fully paid
    const migratedPaid = fine.paid && paymentsFor(fine.id).length === 0 ? fine.amount : 0;
    const totalPaid = paid + migratedPaid;
    return Math.max(0, fine.amount - totalPaid);
  };
  const statusFor = (fine: Fine) => {
    const r = remainingFor(fine);
    if (r <= 0.0001) return 'PAID';
    const paid = fine.amount - r;
    return paid > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
  };

  const pendingFines = fines.filter((f) => remainingFor(f) > 0.0001);

  const openCollect = (fine: Fine) => {
    const rem = remainingFor(fine);
    setCollectFine(fine);
    setCollectForm({ amount: rem.toFixed(2), method: 'Cash', date: todayISO(), reference: '', notes: '' });
  };

  const submitCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectFine) return;
    const amt = Number(collectForm.amount);
    if (isNaN(amt) || amt <= 0) { toast.show('Amount must be positive', 'error'); return; }
    const rem = remainingFor(collectFine);
    if (amt > rem + 0.0001) { toast.show('Amount exceeds outstanding balance', 'error'); return; }
    setSubmitting(true);
    try {
      const res = await collectFinePayment(collectFine.id, amt, collectForm.method, collectForm.date, collectForm.reference, collectForm.notes);
      toast.show('Payment collected', 'success');
      setCollectFine(null);
      await load();
      if (res.payment?.paymentId) {
        try {
          const r = await getPaymentReceipt(res.payment.paymentId);
          setReceipt(r);
        } catch {}
      }
    } catch (err: any) {
      toast.show(err.message || 'Payment failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPayments = payments.filter((p) => {
    if (q && !`${p.paymentId} ${p.studentName} ${p.edId} ${p.method}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (methodFilter && p.method !== methodFilter) return false;
    if (from && p.date < from) return false;
    if (to && p.date > to) return false;
    return true;
  });

  const totalCollections = payments.reduce((a, p) => a + Number(p.amount || 0), 0);
  const cashTotal = payments.filter((p) => p.method === 'Cash').reduce((a, p) => a + Number(p.amount || 0), 0);
  const upiTotal = payments.filter((p) => p.method === 'UPI').reduce((a, p) => a + Number(p.amount || 0), 0);
  const bankTotal = payments.filter((p) => p.method === 'Bank Transfer').reduce((a, p) => a + Number(p.amount || 0), 0);
  const pendingTotal = pendingFines.reduce((a, f) => a + remainingFor(f), 0);

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Card className="p-4"><p className="text-xs text-slate-500">Total Collections</p><p className="text-lg font-bold text-green-700">{formatCurrency(totalCollections)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Cash</p><p className="text-lg font-bold">{formatCurrency(cashTotal)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">UPI</p><p className="text-lg font-bold">{formatCurrency(upiTotal)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Bank Transfer</p><p className="text-lg font-bold">{formatCurrency(bankTotal)}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Pending Fines</p><p className="text-lg font-bold text-red-700">{formatCurrency(pendingTotal)}</p></Card>
      </div>

      <div className="flex gap-2">
        <Button variant={tab === 'pending' ? 'primary' : 'secondary'} onClick={() => setTab('pending')}>Pending Fines</Button>
        <Button variant={tab === 'history' ? 'primary' : 'secondary'} onClick={() => setTab('history')}>Payment History</Button>
      </div>

      {tab === 'pending' && (
        <Card>
          {pendingFines.length === 0 ? <EmptyState text="No pending fines" /> : (
            <Table headers={['Student', 'ED ID', 'Book', 'Total Fine', 'Paid', 'Balance', 'Status', 'Action']}>
              {pendingFines.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3">{studentName(f.studentId)}</td>
                  <td className="px-4 py-3">{studentEd(f.studentId)}</td>
                  <td className="px-4 py-3">{bookName(f.id)}</td>
                  <td className="px-4 py-3">{formatCurrency(f.amount)}</td>
                  <td className="px-4 py-3">{formatCurrency(f.amount - remainingFor(f))}</td>
                  <td className="px-4 py-3">{formatCurrency(remainingFor(f))}</td>
                  <td className="px-4 py-3"><Badge color={statusFor(f) === 'PAID' ? 'green' : statusFor(f) === 'PARTIALLY_PAID' ? 'amber' : 'red'}>{statusFor(f)}</Badge></td>
                  <td className="px-4 py-3">
                    <Button size="sm" onClick={() => openCollect(f)}><DollarSign className="h-4 w-4" /> Collect</Button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      {tab === 'history' && (
        <Card>
          <div className="p-4 flex flex-col sm:flex-row gap-3 flex-wrap items-end">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input className="pl-9" placeholder="Search payment ID, student, ED ID, method..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-40">
              <option value="">All methods</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </Select>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {filteredPayments.length === 0 ? <EmptyState text="No payments found" /> : (
            <Table headers={['Payment ID', 'Student', 'ED ID', 'Amount', 'Method', 'Date', 'Receipt']}>
              {filteredPayments.map((p) => (
                <tr key={p.paymentId}>
                  <td className="px-4 py-3 text-xs">{p.paymentId}</td>
                  <td className="px-4 py-3">{p.studentName}</td>
                  <td className="px-4 py-3">{p.edId}</td>
                  <td className="px-4 py-3">{formatCurrency(p.amount)}</td>
                  <td className="px-4 py-3">{p.method}</td>
                  <td className="px-4 py-3">{formatDate(p.date)}</td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant="secondary" onClick={async () => {
                      try { const r = await getPaymentReceipt(p.paymentId); setReceipt(r); } catch (e: any) { toast.show(e.message, 'error'); }
                    }}><Receipt className="h-4 w-4" /> View</Button>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}

      <Modal open={!!collectFine} onClose={() => setCollectFine(null)} title="Collect Fine"
        footer={<><Button variant="secondary" onClick={() => setCollectFine(null)}>Cancel</Button><Button onClick={submitCollect as any} disabled={submitting}>{submitting ? 'Processing...' : 'Confirm Payment'}</Button></>}>
        {collectFine && (
          <form onSubmit={submitCollect} className="space-y-3 text-sm">
            <div><span className="font-medium">Student:</span> {studentName(collectFine.studentId)} ({studentEd(collectFine.studentId)})</div>
            <div><span className="font-medium">Book:</span> {bookName(collectFine.id)}</div>
            <div><span className="font-medium">Total Fine:</span> {formatCurrency(collectFine.amount)}</div>
            <div><span className="font-medium">Already Paid:</span> {formatCurrency(collectFine.amount - remainingFor(collectFine))}</div>
            <div><span className="font-medium">Outstanding Balance:</span> {formatCurrency(remainingFor(collectFine))}</div>
            <div><label className="text-sm font-medium">Amount Received (₹)</label><Input type="number" step="0.01" value={collectForm.amount} onChange={(e) => setCollectForm({ ...collectForm, amount: e.target.value })} required /></div>
            <div><label className="text-sm font-medium">Payment Method</label>
              <Select value={collectForm.method} onChange={(e) => setCollectForm({ ...collectForm, method: e.target.value })}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </Select>
            </div>
            <div><label className="text-sm font-medium">Payment Date</label><Input type="date" value={collectForm.date} onChange={(e) => setCollectForm({ ...collectForm, date: e.target.value })} /></div>
            <div><label className="text-sm font-medium">Reference (optional)</label><Input value={collectForm.reference} onChange={(e) => setCollectForm({ ...collectForm, reference: e.target.value })} /></div>
            <div><label className="text-sm font-medium">Notes (optional)</label><Input value={collectForm.notes} onChange={(e) => setCollectForm({ ...collectForm, notes: e.target.value })} /></div>
          </form>
        )}
      </Modal>

      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Payment Receipt">
        {receipt && (
          <div className="space-y-2 text-sm" id="receipt-print">
            <div className="text-center font-bold text-lg">{receipt.libraryName}</div>
            <div className="text-center text-xs text-slate-500">Payment Receipt</div>
            <hr />
            <div><span className="font-medium">Receipt No:</span> {receipt.receiptNumber}</div>
            <div><span className="font-medium">Date:</span> {formatDate(receipt.payment.date)}</div>
            <div><span className="font-medium">Student:</span> {receipt.student?.name}</div>
            <div><span className="font-medium">ED ID:</span> {receipt.student?.edId}</div>
            <div><span className="font-medium">Book:</span> {receipt.book?.name}</div>
            <div><span className="font-medium">Total Fine:</span> {formatCurrency(receipt.fine.total)}</div>
            <div><span className="font-medium">Amount Received:</span> {formatCurrency(receipt.payment.amount)}</div>
            <div><span className="font-medium">Payment Method:</span> {receipt.payment.method}</div>
            <div><span className="font-medium">Collected By:</span> {receipt.payment.collectedBy}</div>
            <div><span className="font-medium">Remaining Balance:</span> {formatCurrency(receipt.fine.remaining)}</div>
            {receipt.payment.reference && <div><span className="font-medium">Reference:</span> {receipt.payment.reference}</div>}
            {receipt.payment.notes && <div><span className="font-medium">Notes:</span> {receipt.payment.notes}</div>}
            <hr />
            <div className="text-center text-xs text-slate-500">Thank you</div>
          </div>
        )}
        <div className="mt-3 flex justify-end">
          <Button onClick={() => window.print()}>Print Receipt</Button>
        </div>
      </Modal>
    </div>
  );
}