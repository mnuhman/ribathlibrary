import type {
  Student, Book, Category, Transaction, Fine, Settings, ActivityLog, User,
} from './types';
import { uid } from './utils';

const KEY = 'ribath_demo_v1';

interface DemoState {
  users: User[];
  students: Student[];
  books: Book[];
  categories: Category[];
  transactions: Transaction[];
  fines: Fine[];
  finePayments: any[];
  settings: Settings;
  activity: ActivityLog[];
  session: { userId: string } | null;
}

const defaultState = (): DemoState => {
  const now = new Date().toISOString();
  const cats: Category[] = [
    { id: uid('cat'), name: 'Fiction' },
    { id: uid('cat'), name: 'Non-Fiction' },
    { id: uid('cat'), name: 'Science' },
    { id: uid('cat'), name: 'History' },
    { id: uid('cat'), name: 'Computer Science' },
  ];
  const students: Student[] = [
    { id: uid('stu'), name: 'Aarav Sharma', batch: '2024', edId: 'ED001', createdAt: now, updatedAt: now },
    { id: uid('stu'), name: 'Diya Patel', batch: '2023', edId: 'ED002', createdAt: now, updatedAt: now },
    { id: uid('stu'), name: 'Rohan Mehta', batch: '2024', edId: 'ED003', createdAt: now, updatedAt: now },
  ];
  const books: Book[] = [
    { id: uid('bk'), bookNo: 'BK001', name: 'Clean Code', author: 'Robert C. Martin', category: 'Computer Science', publisher: 'Prentice Hall', rate: 450, totalQty: 5, availableQty: 4, createdAt: now, updatedAt: now },
    { id: uid('bk'), bookNo: 'BK002', name: 'The Pragmatic Programmer', author: 'Andrew Hunt', category: 'Computer Science', publisher: 'Addison-Wesley', rate: 520, totalQty: 3, availableQty: 3, createdAt: now, updatedAt: now },
    { id: uid('bk'), bookNo: 'BK003', name: 'A Brief History of Time', author: 'Stephen Hawking', category: 'Science', publisher: 'Bantam', rate: 399, totalQty: 4, availableQty: 4, createdAt: now, updatedAt: now },
    { id: uid('bk'), bookNo: 'BK004', name: 'Sapiens', author: 'Yuval Noah Harari', category: 'History', publisher: 'Harper', rate: 499, totalQty: 6, availableQty: 5, createdAt: now, updatedAt: now },
  ];
  return {
    users: [
      { id: uid('usr'), username: 'chairman', role: 'admin', name: 'Chairman of Library' },
    ],
    students,
    books,
    categories: cats,
    transactions: [],
    fines: [],
    finePayments: [],
    settings: { libraryName: 'RIBATH Library', finePerDay: 5, defaultBorrowDays: 14, currency: '₹' },
    activity: [],
    session: null,
  };
};

export function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const s = defaultState();
      saveState(s);
      return s;
    }
    return JSON.parse(raw) as DemoState;
  } catch {
    const s = defaultState();
    saveState(s);
    return s;
  }
}

export function saveState(s: DemoState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function resetState(): DemoState {
  const s = defaultState();
  saveState(s);
  return s;
}

export function logActivity(s: DemoState, action: string, details: string, user: string): void {
  s.activity.unshift({ id: uid('act'), timestamp: new Date().toISOString(), action, details, user });
  s.activity = s.activity.slice(0, 50);
}