export type Role = 'admin' | 'librarian';

export interface User {
  id: string;
  username: string;
  role: Role;
  name: string;
}

export interface Student {
  id: string;
  name: string;
  batch: string;
  edId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Book {
  id: string;
  bookNo: string;
  name: string;
  author: string;
  category: string;
  publisher: string;
  rate: number;
  totalQty: number;
  availableQty: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface Transaction {
  id: string;
  studentId: string;
  bookId: string;
  issueDate: string;
  dueDate: string;
  returnDate: string | null;
  status: 'issued' | 'returned' | 'overdue';
  fine: number;
  createdAt: string;
}

export interface Fine {
  id: string;
  transactionId: string;
  studentId: string;
  amount: number;
  paid: boolean;
  createdAt: string;
  paidAt: string | null;
}

export interface Settings {
  libraryName: string;
  finePerDay: number;
  defaultBorrowDays: number;
  currency: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  action: string;
  details: string;
  user: string;
}

export interface DashboardStats {
  totalStudents: number;
  totalBooks: number;
  availableBooks: number;
  borrowedBooks: number;
  overdueBooks: number;
  totalFinesCollected: number;
  pendingFines: number;
  recentActivities: ActivityLog[];
}