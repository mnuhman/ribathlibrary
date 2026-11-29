import React, { useEffect, useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { listBooks, addBook, updateBook, deleteBook, listCategories, listTransactions, addCategory } from '../lib/api';
import type { Book, Category, Transaction } from '../lib/types';
import { formatCurrency } from '../lib/utils';
import { Card, Button, Input, Select, Modal, Table, Badge, Spinner, EmptyState, Pagination } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { Plus, Search, Pencil, Trash2, Eye } from 'lucide-react';

const PAGE = 100;

export default function Books() {
  const [books, setBooks] = useState<Book[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [availFilter, setAvailFilter] = useState('');
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<{ open: boolean; editing?: Book }>({ open: false });
  const [view, setView] = useState<Book | null>(null);
  const [form, setForm] = useState({ bookNo: '', name: '', author: '', category: '', publisher: '', rate: '', totalQty: '', availableQty: '' });
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const [b, c, t] = await Promise.all([listBooks(), listCategories(), listTransactions()]);
      setBooks(b); setCats(c); setTxns(t);
      if (!form.category && c.length) setForm((f) => ({ ...f, category: c[0].name }));
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const bookNoKey = (bn: string) => {
    const m = String(bn || '').trim().match(/^([A-Z]+)(\d+)$/);
    if (!m) return null;
    return { prefix: m[1], num: parseInt(m[2], 10) };
  };
  const compareBookNo = (a: Book, b: Book) => {
    const ka = bookNoKey(a.bookNo);
    const kb = bookNoKey(b.bookNo);
    if (!ka && !kb) return 0;
    if (!ka) return 1;
    if (!kb) return -1;
    if (ka.prefix !== kb.prefix) return ka.prefix.localeCompare(kb.prefix);
    return ka.num - kb.num;
  };
  const filtered = books.filter((b) => {
    if (q && !`${b.name} ${b.author} ${b.publisher}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (catFilter && b.category !== catFilter) return false;
    if (availFilter === 'available' && b.availableQty <= 0) return false;
    if (availFilter === 'unavailable' && b.availableQty > 0) return false;
    return true;
  });
  const sorted = [...filtered].sort(compareBookNo);
  const paged = sorted.slice((page - 1) * PAGE, page * PAGE);

  const openAdd = () => {
    setForm({ bookNo: '', name: '', author: '', category: cats[0]?.name || '', publisher: '', rate: '', totalQty: '', availableQty: '' });
    setModal({ open: true });
  };
  const openEdit = (b: Book) => {
    setForm({ bookNo: b.bookNo || '', name: b.name, author: b.author, category: b.category, publisher: b.publisher, rate: String(b.rate), totalQty: String(b.totalQty), availableQty: String(b.availableQty) });
    setModal({ open: true, editing: b });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = Number(form.rate);
    const total = Number(form.totalQty);
    const avail = form.availableQty === '' ? total : Number(form.availableQty);
    const bookNo = form.bookNo.trim();
    if (bookNo && !/^[A-Z]+0*[1-9][0-9]*$/.test(bookNo)) {
      toast.show('Invalid Book No format (e.g. A001, AA001)', 'error');
      return;
    }
    if (isNaN(rate) || rate < 0) { toast.show('Invalid price', 'error'); return; }
    if (isNaN(total) || total < 0) { toast.show('Invalid quantity', 'error'); return; }
    if (avail < 0 || avail > total) { toast.show('Invalid available quantity', 'error'); return; }
    try {
      if (modal.editing) {
        await updateBook(modal.editing.id, { bookNo, name: form.name, author: form.author, category: form.category, publisher: form.publisher, rate, totalQty: total, availableQty: avail });
        toast.show('Book updated', 'success');
      } else {
        await addBook({ bookNo, name: form.name, author: form.author, category: form.category, publisher: form.publisher, rate, totalQty: total, availableQty: avail } as any);
        toast.show('Book added', 'success');
      }
      setModal({ open: false });
      load();
    } catch (err: any) { toast.show(err.message, 'error'); }
  };

  const remove = async (b: Book) => {
    if (!confirm(`Delete ${b.name}?`)) return;
    try { await deleteBook(b.id); toast.show('Book deleted', 'success'); load(); }
    catch (err: any) { toast.show(err.message, 'error'); }
  };

  const issuedCount = (id: string) => txns.filter((t) => t.bookId === id && t.status !== 'returned').length;

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const norm = (o: any, keys: string[]) => {
        for (const k of Object.keys(o)) {
          const kl = k.toLowerCase().trim();
          if (keys.some((key) => kl === key || kl.includes(key))) return o[k];
        }
        return '';
      };
      let imported = 0;
      for (const r of rows) {
        const bookNo = String(norm(r, ['book no', 'book number', 'accession no', 'accession number', 'book_no'])).trim();
        const name = String(norm(r, ['book title', 'title', 'book name', 'name', 'book', 'പുസ്തകം'])).trim();
        if (!name) continue;
        const author = String(norm(r, ['author', 'രചയിതാവ്'])).trim();
        const category = String(norm(r, ['category'])).trim() || 'Uncategorized';
        const publisher = String(norm(r, ['publisher'])).trim();
        const rate = Number(norm(r, ['rate', 'price']) || 0);
        let total = Number(norm(r, ['total quantity', 'total', 'quantity', 'total qty', 'total_quantity', 'qty']) || 0);
        if (!total || isNaN(total)) total = 1;
        const availRaw = norm(r, ['available quantity', 'available', 'available qty', 'available_quantity']);
        const avail = availRaw === '' ? total : Number(availRaw);
        if (!cats.some((c) => c.name.toLowerCase() === category.toLowerCase())) {
          try { await addCategory(category); } catch {}
        }
        try {
          await addBook({ bookNo, name, author, category, publisher, rate, totalQty: total, availableQty: avail } as any);
          imported++;
        } catch (err) { console.error(err); }
      }
      toast.show(`Imported ${imported} of ${rows.length} books`, 'success');
      load();
    } catch (err: any) {
      toast.show(err.message || 'Import failed', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3 justify-between flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input className="pl-9" placeholder="Search books..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <div className="flex gap-2 flex-wrap">
          <Select value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setPage(1); }} className="w-40">
            <option value="">All categories</option>
            {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
          </Select>
          <Select value={availFilter} onChange={(e) => { setAvailFilter(e.target.value); setPage(1); }} className="w-40">
            <option value="">All availability</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
          </Select>
          <Button onClick={openAdd}><Plus className="h-4 w-4" /> Add Book</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>Import CSV/Excel</Button>
          <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleImport} />
        </div>
      </div>

      <Card>
        {paged.length === 0 ? <EmptyState text="No books found" /> : (
          <Table headers={['Book No', 'Name', 'Author', 'Category', 'Rate', 'Total', 'Available', 'Actions']}>
            {paged.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">{b.bookNo || '—'}</td>
                <td className="px-4 py-3 font-medium">{b.name}</td>
                <td className="px-4 py-3">{b.author}</td>
                <td className="px-4 py-3">{b.category}</td>
                <td className="px-4 py-3">{formatCurrency(b.rate)}</td>
                <td className="px-4 py-3">{b.totalQty}</td>
                <td className="px-4 py-3">
                  <Badge color={b.availableQty > 0 ? 'green' : 'red'}>{b.availableQty}</Badge>
                </td>
                <td className="px-4 py-3 flex gap-2">
                  <button onClick={() => setView(b)} className="text-blue-700"><Eye className="h-4 w-4" /></button>
                  <button onClick={() => openEdit(b)} className="text-slate-600"><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => remove(b)} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </Table>
        )}
        <Pagination page={page} total={filtered.length} pageSize={PAGE} onChange={setPage} />
      </Card>

      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.editing ? 'Edit Book' : 'Add Book'}
        footer={<><Button variant="secondary" onClick={() => setModal({ open: false })}>Cancel</Button><Button onClick={submit as any}>Save</Button></>}>
        <form onSubmit={submit} className="space-y-3">
          <div><label className="text-sm font-medium">Book No</label><Input value={form.bookNo} onChange={(e) => setForm({ ...form, bookNo: e.target.value })} /></div>
          <div><label className="text-sm font-medium">Book Name</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">Author</label><Input value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">Category</label>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </Select>
          </div>
          <div><label className="text-sm font-medium">Publisher</label><Input value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} /></div>
          <div><label className="text-sm font-medium">Rate (₹)</label><Input type="number" step="0.01" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">Total Quantity</label><Input type="number" value={form.totalQty} onChange={(e) => setForm({ ...form, totalQty: e.target.value })} required /></div>
          <div><label className="text-sm font-medium">Available Quantity</label><Input type="number" value={form.availableQty} onChange={(e) => setForm({ ...form, availableQty: e.target.value })} placeholder="defaults to total" /></div>
        </form>
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title="Book Details">
        {view && (
          <div className="space-y-2 text-sm">
            <div><span className="font-medium">Book No:</span> {view.bookNo || '—'}</div>
          <div><span className="font-medium">Name:</span> {view.name}</div>
            <div><span className="font-medium">Author:</span> {view.author}</div>
            <div><span className="font-medium">Category:</span> {view.category}</div>
            <div><span className="font-medium">Publisher:</span> {view.publisher}</div>
            <div><span className="font-medium">Rate:</span> {formatCurrency(view.rate)}</div>
            <div><span className="font-medium">Total:</span> {view.totalQty}</div>
            <div><span className="font-medium">Available:</span> {view.availableQty}</div>
            <div><span className="font-medium">Currently issued:</span> {issuedCount(view.id)}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}