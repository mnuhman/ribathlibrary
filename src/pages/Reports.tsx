import { useEffect, useState } from 'react';
import { listStudents, listBooks, listTransactions, listFines } from '../lib/api';
import type { Student, Book, Transaction, Fine } from '../lib/types';
import { formatCurrency, formatDate, downloadCSV } from '../lib/utils';
import { Card, Button, Select, Input, Spinner, Table } from '../components/ui';
import { useToast } from '../context/ToastContext';

export default function Reports() {
  const [students, setStudents] = useState<Student[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [fines, setFines] = useState<Fine[]>([]);
  // categories not needed here
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState('students');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const toast = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const [s, b, t, f] = await Promise.all([listStudents(), listBooks(), listTransactions(), listFines()]);
      setStudents(s); setBooks(b); setTxns(t); setFines(f);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const inRange = (d: string) => {
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  const exportStudents = () => {
    const rows = students.map((s) => ({ Name: s.name, Batch: s.batch, 'ED ID': s.edId, Created: s.createdAt }));
    downloadCSV('students.csv', rows);
  };
  const exportBooks = () => {
    const sorted = [...books].sort((a, b) => {
      const ka = String(a.bookNo || '').trim().match(/^([A-Z]+)(\d+)$/);
      const kb = String(b.bookNo || '').trim().match(/^([A-Z]+)(\d+)$/);
      if (!ka && !kb) return 0;
      if (!ka) return 1;
      if (!kb) return -1;
      if (ka[1] !== kb[1]) return ka[1].localeCompare(kb[1]);
      return parseInt(ka[2], 10) - parseInt(kb[2], 10);
    });
    const rows = sorted.map((b) => ({ 'Book No': b.bookNo, Name: b.name, Author: b.author, Category: b.category, Publisher: b.publisher, Rate: b.rate, Total: b.totalQty, Available: b.availableQty }));
    downloadCSV('books.csv', rows);
  };
  const exportTxns = () => {
    const rows = txns.filter((t) => inRange(t.issueDate)).map((t) => ({
      Student: students.find((s) => s.id === t.studentId)?.name || t.studentId,
      Book: books.find((b) => b.id === t.bookId)?.name || t.bookId,
      'Issue Date': t.issueDate, 'Due Date': t.dueDate, 'Return Date': t.returnDate || '', Status: t.status, Fine: t.fine,
    }));
    downloadCSV('transactions.csv', rows);
  };
  const exportOverdue = () => {
    const rows = txns.filter((t) => t.status === 'overdue').map((t) => ({
      Student: students.find((s) => s.id === t.studentId)?.name || t.studentId,
      Book: books.find((b) => b.id === t.bookId)?.name || t.bookId,
      'Due Date': t.dueDate, 'Days Overdue': Math.max(0, Math.round((Date.now() - new Date(t.dueDate).getTime()) / 86400000)),
    }));
    downloadCSV('overdue.csv', rows);
  };
  const exportFines = () => {
    const rows = fines.map((f) => ({
      Student: students.find((s) => s.id === f.studentId)?.name || f.studentId,
      Amount: f.amount, Paid: f.paid ? 'Yes' : 'No', Created: f.createdAt, PaidAt: f.paidAt || '',
    }));
    downloadCSV('fines.csv', rows);
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <Card>
        <div className="p-4 border-b border-slate-100 font-semibold">Reports</div>
        <div className="p-4 flex flex-col sm:flex-row gap-3 flex-wrap items-end">
          <div>
            <label className="text-sm font-medium">Report Type</label>
            <Select value={report} onChange={(e) => setReport(e.target.value)}>
              <option value="students">Student List</option>
              <option value="books">Book Inventory</option>
              <option value="txns">Issued & Returned</option>
              <option value="overdue">Overdue Books</option>
              <option value="fines">Fine Collection</option>
            </Select>
          </div>
          <div><label className="text-sm font-medium">From</label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div><label className="text-sm font-medium">To</label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <Button onClick={() => {
            if (report === 'students') exportStudents();
            else if (report === 'books') exportBooks();
            else if (report === 'txns') exportTxns();
            else if (report === 'overdue') exportOverdue();
            else exportFines();
            toast.show('CSV exported', 'success');
          }}>Export CSV</Button>
        </div>
      </Card>

      <Card>
        {report === 'students' && (
          <Table headers={['Name', 'Batch', 'ED ID']}>
            {[...students].sort((a, b) => {
              const na = parseInt(String(a.edId).trim(), 10);
              const nb = parseInt(String(b.edId).trim(), 10);
              if (isNaN(na) && isNaN(nb)) return String(a.edId).localeCompare(String(b.edId));
              if (isNaN(na)) return 1;
              if (isNaN(nb)) return -1;
              return na - nb;
            }).map((s) => <tr key={s.id}><td className="px-4 py-3">{s.name}</td><td className="px-4 py-3">{s.batch}</td><td className="px-4 py-3">{s.edId}</td></tr>)}
          </Table>
        )}
        {report === 'books' && (
          <Table headers={['Book No', 'Name', 'Author', 'Category', 'Rate', 'Total', 'Available']}>
            {[...books].sort((a, b) => {
              const ka = String(a.bookNo || '').trim().match(/^([A-Z]+)(\d+)$/);
              const kb = String(b.bookNo || '').trim().match(/^([A-Z]+)(\d+)$/);
              if (!ka && !kb) return 0;
              if (!ka) return 1;
              if (!kb) return -1;
              if (ka[1] !== kb[1]) return ka[1].localeCompare(kb[1]);
              return parseInt(ka[2], 10) - parseInt(kb[2], 10);
            }).map((b) => <tr key={b.id}><td className="px-4 py-3">{b.bookNo || '—'}</td><td className="px-4 py-3">{b.name}</td><td className="px-4 py-3">{b.author}</td><td className="px-4 py-3">{b.category}</td><td className="px-4 py-3">{formatCurrency(b.rate)}</td><td className="px-4 py-3">{b.totalQty}</td><td className="px-4 py-3">{b.availableQty}</td></tr>)}
          </Table>
        )}
        {report === 'txns' && (
          <Table headers={['Student', 'Book', 'Issue', 'Due', 'Return', 'Status', 'Fine']}>
            {txns.filter((t) => inRange(t.issueDate)).map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3">{students.find((s) => s.id === t.studentId)?.name}</td>
                <td className="px-4 py-3">{books.find((b) => b.id === t.bookId)?.name}</td>
                <td className="px-4 py-3">{formatDate(t.issueDate)}</td>
                <td className="px-4 py-3">{formatDate(t.dueDate)}</td>
                <td className="px-4 py-3">{formatDate(t.returnDate)}</td>
                <td className="px-4 py-3">{t.status}</td>
                <td className="px-4 py-3">{formatCurrency(t.fine)}</td>
              </tr>
            ))}
          </Table>
        )}
        {report === 'overdue' && (
          <Table headers={['Student', 'Book', 'Due Date']}>
            {txns.filter((t) => t.status === 'overdue').map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3">{students.find((s) => s.id === t.studentId)?.name}</td>
                <td className="px-4 py-3">{books.find((b) => b.id === t.bookId)?.name}</td>
                <td className="px-4 py-3">{formatDate(t.dueDate)}</td>
              </tr>
            ))}
          </Table>
        )}
        {report === 'fines' && (
          <Table headers={['Student', 'Amount', 'Paid', 'Created']}>
            {fines.map((f) => (
              <tr key={f.id}>
                <td className="px-4 py-3">{students.find((s) => s.id === f.studentId)?.name}</td>
                <td className="px-4 py-3">{formatCurrency(f.amount)}</td>
                <td className="px-4 py-3">{f.paid ? 'Yes' : 'No'}</td>
                <td className="px-4 py-3">{formatDate(f.createdAt.slice(0, 10))}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}