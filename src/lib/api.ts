import type {
  Student, Book, Category, Transaction, Fine, Settings, ActivityLog, User, DashboardStats,
} from './types';
import { uid, todayISO, daysBetween } from './utils';
import { loadState, saveState, logActivity } from './storage';

const CONFIG_KEY = 'ribath_config';

export interface AppConfig {
  mode: 'demo' | 'remote';
  gasUrl: string;
  token: string;
  user: User | null;
}

export function getConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { mode: 'remote', gasUrl: 'https://script.google.com/macros/s/AKfycbzDHEhBFYCXSyf7i0d5ifIYYVsacw-bgyTaSdwXJ3jdSUpk0N9c_nI9CKh1WR4g59p0fA/exec', token: '', user: null };
}

export function setConfig(c: Partial<AppConfig>): AppConfig {
  const cur = getConfig();
  const next = { ...cur, ...c };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  return next;
}

// ---------- Remote helpers ----------
async function remoteCall(action: string, payload: any = {}): Promise<any> {
  const cfg = getConfig();
  if (!cfg.gasUrl) throw new Error('Google Apps Script URL not configured');
  const res = await fetch(cfg.gasUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ action, token: cfg.token, ...payload }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data && data.error) {
    if (String(data.error).toLowerCase().includes('unauthorized')) {
      logout();
      if (typeof window !== 'undefined') window.location.href = '/login';
    }
    throw new Error(data.error);
  }
  return data;
}

// ---------- Demo helpers ----------
function demoState() { return loadState(); }

// ---------- Auth ----------
export async function login(username: string, password: string): Promise<User> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const data = await remoteCall('login', { username, password });
    const user = data.user as User;
    setConfig({ token: data.token, user });
    return user;
  }
  // demo
  const s = demoState();
  const u = s.users.find((x) => x.username === username);
  if (!u) throw new Error('Invalid credentials');
  // demo password rule: password === username OR 'password'
  if (password !== username && password !== 'password') throw new Error('Invalid credentials');
  s.session = { userId: u.id };
  saveState(s);
  setConfig({ user: u });
  return u;
}

export function logout(): void {
  const cfg = getConfig();
  if (cfg.mode === 'remote') {
    remoteCall('logout').catch(() => {});
  }
  const s = loadState();
  s.session = null;
  saveState(s);
  setConfig({ user: null, token: '' });
}

export function currentUser(): User | null {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && !cfg.token) return null;
  return cfg.user;
}

// ---------- Settings ----------
export async function getSettings(): Promise<Settings> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('getSettings');
    return d.settings;
  }
  return demoState().settings;
}

export async function saveSettings(settings: Settings): Promise<Settings> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('saveSettings', { settings });
    return d.settings;
  }
  const s = demoState();
  s.settings = settings;
  const u = cfg.user?.username || 'system';
  logActivity(s, 'Settings updated', 'Library settings saved', u);
  saveState(s);
  return s.settings;
}

// ---------- Categories ----------
export async function listCategories(): Promise<Category[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listCategories');
    return d.categories;
  }
  return demoState().categories;
}

export async function addCategory(name: string): Promise<Category> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('addCategory', { name });
    return d.category;
  }
  if (!name || !String(name).trim()) throw new Error('Category name required');
  const s = demoState();
  if (s.categories.some((c) => c.name.toLowerCase() === String(name).trim().toLowerCase())) throw new Error('Category already exists');
  const trimmed = String(name).trim();
  const c: Category = { id: uid('cat'), name: trimmed };
  s.categories.push(c);
  logActivity(s, 'Category added', name, cfg.user?.username || 'system');
  saveState(s);
  return c;
}

export async function updateCategory(id: string, name: string): Promise<Category> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('updateCategory', { id, name });
    return d.category;
  }
  const s = demoState();
  const c = s.categories.find((x) => x.id === id);
  if (!c) throw new Error('Not found');
  // update books category name too
  const old = c.name;
  c.name = name;
  s.books.forEach((b) => { if (b.category === old) b.category = name; });
  logActivity(s, 'Category updated', `${old} -> ${name}`, cfg.user?.username || 'system');
  saveState(s);
  return c;
}

export async function deleteCategory(id: string): Promise<void> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    await remoteCall('deleteCategory', { id });
    return;
  }
  const s = demoState();
  const c = s.categories.find((x) => x.id === id);
  if (!c) throw new Error('Not found');
  if (s.books.some((b) => b.category === c.name)) throw new Error('Category in use by books');
  s.categories = s.categories.filter((x) => x.id !== id);
  logActivity(s, 'Category deleted', c.name, cfg.user?.username || 'system');
  saveState(s);
}

// ---------- Students ----------
export async function listStudents(): Promise<Student[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listStudents');
    return d.students;
  }
  return demoState().students;
}

export async function addStudent(data: Omit<Student, 'id' | 'createdAt' | 'updatedAt'>): Promise<Student> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('addStudent', { student: data });
    return d.student;
  }
  if (!data.name || !data.edId) throw new Error('Name and Student ID required');
  const edId = String(data.edId).trim();
  if (!/^[0-9]+$/.test(edId) || Number(edId) <= 0) throw new Error('Student ID must be a positive number');
  const s = demoState();
  if (s.students.some((x) => String(x.edId).trim() === edId)) throw new Error('Student ID already exists');
  data.edId = edId;
  const now = new Date().toISOString();
  const st: Student = { id: uid('stu'), ...data, createdAt: now, updatedAt: now };
  s.students.push(st);
  logActivity(s, 'Student added', `${st.name} (${st.edId})`, cfg.user?.username || 'system');
  saveState(s);
  return st;
}

export async function updateStudent(id: string, data: Partial<Student>): Promise<Student> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('updateStudent', { id, student: data });
    return d.student;
  }
  const s = demoState();
  const st = s.students.find((x) => x.id === id);
  if (!st) throw new Error('Not found');
  if (data.edId) {
    const edId = String(data.edId).trim();
    if (!/^[0-9]+$/.test(edId) || Number(edId) <= 0) throw new Error('Student ID must be a positive number');
    if (edId !== st.edId && s.students.some((x) => String(x.edId).trim() === edId)) throw new Error('Student ID already exists');
    data.edId = edId;
  }
  Object.assign(st, data, { updatedAt: new Date().toISOString() });
  logActivity(s, 'Student updated', st.name, cfg.user?.username || 'system');
  saveState(s);
  return st;
}

export async function deleteStudent(id: string): Promise<void> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    await remoteCall('deleteStudent', { id });
    return;
  }
  const s = demoState();
  const st = s.students.find((x) => x.id === id);
  if (!st) throw new Error('Not found');
  if (s.transactions.some((t) => t.studentId === id && t.status !== 'returned')) throw new Error('Student has active borrows');
  s.students = s.students.filter((x) => x.id !== id);
  logActivity(s, 'Student deleted', st.name, cfg.user?.username || 'system');
  saveState(s);
}

// ---------- Books ----------
export async function listBooks(): Promise<Book[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listBooks');
    return d.books;
  }
  return demoState().books;
}

export async function addBook(data: Omit<Book, 'id' | 'createdAt' | 'updatedAt' | 'availableQty'> & { availableQty?: number }): Promise<Book> {
  const cfg = getConfig();
  const payload = { ...data, availableQty: data.availableQty ?? data.totalQty };
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('addBook', { book: payload });
    return d.book;
  }
  const s = demoState();
  const bn = String((data as any).bookNo || '').trim();
  if (bn && !/^[A-Z]+0*[1-9][0-9]*$/.test(bn)) throw new Error('Invalid Book No format');
  if (bn && s.books.some((b) => String(b.bookNo || '').trim() === bn)) throw new Error('Book No already exists');
  if (data.rate < 0 || data.totalQty < 0) throw new Error('Invalid values');
  const now = new Date().toISOString();
  const b: Book = { id: uid('bk'), bookNo: (data as any).bookNo || '', name: data.name, author: data.author, category: data.category, publisher: data.publisher, rate: data.rate, totalQty: data.totalQty, availableQty: payload.availableQty ?? data.totalQty, createdAt: now, updatedAt: now };
  s.books.push(b);
  logActivity(s, 'Book added', `${b.name}`, cfg.user?.username || 'system');
  saveState(s);
  return b;
}

export async function updateBook(id: string, data: Partial<Book>): Promise<Book> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('updateBook', { id, book: data });
    return d.book;
  }
  const s = demoState();
  const b = s.books.find((x) => x.id === id);
  if (!b) throw new Error('Not found');
  if (data.totalQty !== undefined && data.totalQty < (b.totalQty - b.availableQty)) throw new Error('Total cannot be less than borrowed count');
  Object.assign(b, data, { updatedAt: new Date().toISOString() });
  if (b.availableQty > b.totalQty) b.availableQty = b.totalQty;
  logActivity(s, 'Book updated', b.name, cfg.user?.username || 'system');
  saveState(s);
  return b;
}

export async function deleteBook(id: string): Promise<void> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    await remoteCall('deleteBook', { id });
    return;
  }
  const s = demoState();
  const b = s.books.find((x) => x.id === id);
  if (!b) throw new Error('Not found');
  if (s.transactions.some((t) => t.bookId === id && t.status !== 'returned')) throw new Error('Book has active issues');
  s.books = s.books.filter((x) => x.id !== id);
  logActivity(s, 'Book deleted', b.name, cfg.user?.username || 'system');
  saveState(s);
}

// ---------- Transactions ----------
export async function listTransactions(): Promise<Transaction[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listTransactions');
    return (d.transactions || []).map((t: any) => ({
      ...t,
      issueDate: String(t.issueDate).slice(0, 10),
      dueDate: String(t.dueDate).slice(0, 10),
      returnDate: t.returnDate ? String(t.returnDate).slice(0, 10) : null,
      fine: isNaN(Number(t.fine)) ? 0 : Number(t.fine),
    }));
  }
  // recompute overdue status
  const s = demoState();
  const today = todayISO();
  s.transactions.forEach((t) => {
    if (t.status === 'issued' && t.dueDate < today) t.status = 'overdue';
    if (isNaN(Number(t.fine))) t.fine = 0; else t.fine = Number(t.fine);
  });
  saveState(s);
  return s.transactions;
}

export async function issueBook(studentId: string, bookId: string, issueDate: string, dueDate: string): Promise<Transaction> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('issueBook', { studentId, bookId, issueDate, dueDate });
    return d.transaction;
  }
  const s = demoState();
  const book = s.books.find((b) => b.id === bookId);
  if (!book) throw new Error('Book not found');
  if (book.availableQty <= 0) throw new Error('Book unavailable');
  const student = s.students.find((st) => st.id === studentId);
  if (!student) throw new Error('Student not found');
  const now = new Date().toISOString();
  const t: Transaction = { id: uid('txn'), studentId, bookId, issueDate, dueDate, returnDate: null, status: 'issued', fine: 0, createdAt: now };
  book.availableQty -= 1;
  s.transactions.push(t);
  logActivity(s, 'Book issued', `${book.name} to ${student.name}`, cfg.user?.username || 'system');
  saveState(s);
  return t;
}

export async function deleteAllStudents(): Promise<{ deleted: number }> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('deleteAllStudents');
    return d;
  }
  const s = demoState();
  const txns = s.transactions;
  if (txns.some((t) => t.status !== 'returned')) throw new Error('Cannot delete: active borrows exist');
  const count = s.students.length;
  const ids = s.students.map((st) => st.id);
  s.fines = s.fines.filter((f) => !ids.includes(f.studentId));
  s.finePayments = (s.finePayments || []).filter((p: any) => !ids.includes(p.studentId));
  s.students = [];
  logActivity(s, 'All students deleted', count + ' students', cfg.user?.username || 'system');
  saveState(s);
  return { deleted: count };
}

export async function deleteAllBooks(): Promise<{ deleted: number }> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('deleteAllBooks');
    return d;
  }
  const s = demoState();
  const txns = s.transactions;
  if (txns.some((t) => t.status !== 'returned')) throw new Error('Cannot delete: active issues exist');
  const count = s.books.length;
  s.books = [];
  logActivity(s, 'All books deleted', count + ' books', cfg.user?.username || 'system');
  saveState(s);
  return { deleted: count };
}

export async function deleteTransaction(id: string): Promise<void> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    await remoteCall('deleteTransaction', { id });
    return;
  }
  const s = demoState();
  const t = s.transactions.find((x) => x.id === id);
  if (!t) throw new Error('Transaction not found');
  if (t.status !== 'returned') {
    const book = s.books.find((b) => b.id === t.bookId);
    if (book) {
      let av = book.availableQty + 1;
      if (av > book.totalQty) av = book.totalQty;
      book.availableQty = av;
    }
  }
  const fineIds = s.fines.filter((f) => f.transactionId === id).map((f) => f.id);
  s.finePayments = (s.finePayments || []).filter((p: any) => !fineIds.includes(p.fineId));
  s.fines = s.fines.filter((f) => f.transactionId !== id);
  s.transactions = s.transactions.filter((x) => x.id !== id);
  logActivity(s, 'Transaction deleted', id, cfg.user?.username || 'system');
  saveState(s);
}

export async function returnBook(transactionId: string, returnDate: string): Promise<Transaction> {
  const cfg = getConfig();
  const settings = await getSettings();
  if (!returnDate || isNaN(new Date(returnDate + 'T00:00:00').getTime())) returnDate = todayISO();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('returnBook', { transactionId, returnDate });
    return d.transaction;
  }
  const s = demoState();
  const t = s.transactions.find((x) => x.id === transactionId);
  if (!t) throw new Error('Transaction not found');
  if (t.status === 'returned') throw new Error('Already returned');
  const book = s.books.find((b) => b.id === t.bookId);
  t.returnDate = returnDate;
  t.status = 'returned';
  // fine
  const overdueDays = Math.max(0, daysBetween(t.dueDate, returnDate));
  const fine = overdueDays * (settings.finePerDay || 0);
  t.fine = isNaN(fine) ? 0 : fine;
  if (book) book.availableQty += 1;
  if (fine > 0) {
    const f: Fine = { id: uid('fine'), transactionId: t.id, studentId: t.studentId, amount: fine, paid: false, createdAt: new Date().toISOString(), paidAt: null };
    s.fines.push(f);
  }
  const student = s.students.find((st) => st.id === t.studentId);
  logActivity(s, 'Book returned', `${book?.name} by ${student?.name}` + (fine > 0 ? ` (fine ₹${fine})` : ''), cfg.user?.username || 'system');
  saveState(s);
  return t;
}

export async function collectFinePayment(fineId: string, amount: number, method: string, date: string, reference: string, notes: string): Promise<any> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('collectFinePayment', { fineId, amount, method, date, reference, notes });
    return d;
  }
  // demo: store payment in localStorage? Need demo support. For now, update fine paid if full.
  const s = demoState();
  const f = s.fines.find((x) => x.id === fineId);
  if (!f) throw new Error('Fine not found');
  // demo payments stored in a new array on state? Add demoPayments
  if (!s.finePayments) s.finePayments = [];
  const student = s.students.find((st) => st.id === f.studentId);
  // book not needed here
  const total = f.amount;
  const paidSoFar = s.finePayments.filter((p: any) => p.fineId === fineId).reduce((a: number, p: any) => a + p.amount, 0) + (f.paid && !s.finePayments.some((p: any) => p.fineId === fineId) ? total : 0);
  const remaining = total - paidSoFar;
  if (amount <= 0) throw new Error('Amount must be positive');
  if (amount > remaining + 0.0001) throw new Error('Amount exceeds outstanding balance');
  const payment = { paymentId: uid('pay'), fineId, studentId: f.studentId, edId: student?.edId, transactionId: f.transactionId, amount, method, date, reference, notes, collectedBy: getConfig().user?.name || 'system', createdAt: new Date().toISOString() };
  s.finePayments.push(payment);
  const newPaid = paidSoFar + amount;
  const isPaid = newPaid >= total - 0.0001;
  f.paid = isPaid;
  if (isPaid) f.paidAt = new Date().toISOString();
  logActivity(s, 'Fine payment collected', `${student?.name} paid ${amount}`, getConfig().user?.username || 'system');
  saveState(s);
  return { payment, fine: { id: fineId, total, paid: newPaid, remaining: Math.max(0, total - newPaid), status: isPaid ? 'PAID' : (newPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID') }, student, transaction: s.transactions.find((t) => t.id === f.transactionId) };
}

export async function listFinePayments(filters: any = {}): Promise<any[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listFinePayments', filters || {});
    return d.payments || [];
  }
  const s = demoState();
  if (!s.finePayments) s.finePayments = [];
  const students = s.students;
  let pays = s.finePayments.map((p: any) => ({ ...p, studentName: students.find((st: any) => st.id === p.studentId)?.name || '' }));
  if (filters.q) {
    const q = String(filters.q).toLowerCase();
    pays = pays.filter((p: any) => `${p.paymentId} ${p.studentName} ${p.edId} ${p.method}`.toLowerCase().includes(q));
  }
  if (filters.method) pays = pays.filter((p: any) => p.method === filters.method);
  if (filters.from) pays = pays.filter((p: any) => p.date >= filters.from);
  if (filters.to) pays = pays.filter((p: any) => p.date <= filters.to);
  return pays.sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getFineDetails(fineId: string): Promise<any> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('getFine', { fineId });
    return d;
  }
  const s = demoState();
  const f = s.fines.find((x) => x.id === fineId);
  if (!f) throw new Error('Fine not found');
  const student = s.students.find((st) => st.id === f.studentId);
  const txn = s.transactions.find((t) => t.id === f.transactionId);
  const book = s.books.find((b) => b.id === txn?.bookId);
  const payments = (s.finePayments || []).filter((p: any) => p.fineId === fineId);
  const paidSoFar = payments.reduce((a: number, p: any) => a + p.amount, 0) + (f.paid && payments.length === 0 ? f.amount : 0);
  const total = f.amount;
  const status = paidSoFar >= total - 0.0001 ? 'PAID' : (paidSoFar > 0 ? 'PARTIALLY_PAID' : 'UNPAID');
  return { fine: f, student, transaction: txn, book, payments, paid: paidSoFar, remaining: Math.max(0, total - paidSoFar), status, total };
}

export async function getPaymentReceipt(paymentId: string): Promise<any> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('getPaymentReceipt', { paymentId });
    return d;
  }
  const s = demoState();
  const p = (s.finePayments || []).find((x: any) => x.paymentId === paymentId);
  if (!p) throw new Error('Payment not found');
  const f = s.fines.find((x) => x.id === p.fineId);
  const student = s.students.find((st) => st.id === p.studentId);
  const txn = s.transactions.find((t) => t.id === p.transactionId);
  const book = s.books.find((b) => b.id === txn?.bookId);
  const payments = (s.finePayments || []).filter((x: any) => x.fineId === p.fineId);
  const paid = payments.reduce((a: number, x: any) => a + x.amount, 0) + (f?.paid && payments.length === 0 ? f.amount : 0);
  const total = f?.amount || 0;
  const settings = s.settings;
  return { receiptNumber: p.paymentId, libraryName: settings.libraryName, payment: p, student, fine: { total, paid, remaining: Math.max(0, total - paid) }, transaction: txn, book, collectedBy: p.collectedBy, currency: settings.currency };
}

export async function payFine(fineId: string): Promise<Fine> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('payFine', { fineId });
    return d.fine;
  }
  const s = demoState();
  const f = s.fines.find((x) => x.id === fineId);
  if (!f) throw new Error('Fine not found');
  f.paid = true;
  f.paidAt = new Date().toISOString();
  logActivity(s, 'Fine paid', `₹${f.amount}`, cfg.user?.username || 'system');
  saveState(s);
  return f;
}

export async function listFines(): Promise<Fine[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listFines');
    return d.fines;
  }
  return demoState().fines;
}

// ---------- Activity ----------
export async function listActivity(): Promise<ActivityLog[]> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('listActivity');
    return d.activity;
  }
  return demoState().activity;
}

// ---------- Dashboard ----------
export async function getDashboard(): Promise<DashboardStats> {
  const cfg = getConfig();
  if (cfg.mode === 'remote' && cfg.gasUrl) {
    const d = await remoteCall('getDashboard');
    return d.stats;
  }
  const s = demoState();
  const today = todayISO();
  s.transactions.forEach((t) => { if (t.status === 'issued' && t.dueDate < today) t.status = 'overdue'; });
  saveState(s);
  const totalStudents = s.students.length;
  const totalBooks = s.books.reduce((a, b) => a + b.totalQty, 0);
  const availableBooks = s.books.reduce((a, b) => a + b.availableQty, 0);
  const borrowedBooks = s.transactions.filter((t) => t.status !== 'returned').length;
  const overdueBooks = s.transactions.filter((t) => t.status === 'overdue').length;
  const totalFinesCollected = s.fines.filter((f) => f.paid).reduce((a, f) => a + f.amount, 0);
  const pendingFines = s.fines.filter((f) => !f.paid).reduce((a, f) => a + f.amount, 0);
  return {
    totalStudents,
    totalBooks,
    availableBooks,
    borrowedBooks,
    overdueBooks,
    totalFinesCollected,
    pendingFines,
    recentActivities: s.activity.slice(0, 8),
  };
}

// ---------- Reports helpers ----------
export async function resetDemo(): Promise<void> {
  const { resetState } = await import('./storage');
  resetState();
}