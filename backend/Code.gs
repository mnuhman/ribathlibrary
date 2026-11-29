/**
 * RIBATH Library Management System — Google Apps Script Backend (optimized)
 */
const SHEETS = {
  Users: ['id','username','passwordHash','role','name','createdAt'],
  Students: ['id','name','batch','edId','createdAt','updatedAt'],
  Books: ['id','bookNo','name','author','category','publisher','rate','totalQty','availableQty','createdAt','updatedAt'],
  Categories: ['id','name'],
  Transactions: ['id','studentId','bookId','issueDate','dueDate','returnDate','status','fine','createdAt'],
  Fines: ['id','transactionId','studentId','amount','paid','createdAt','paidAt'],
  FinePayments: ['PaymentID','FineID','StudentID','EDID','TransactionID','Amount','PaymentMethod','PaymentDate','Reference','Notes','CollectedBy','CreatedAt'],
  Settings: ['libraryName','finePerDay','defaultBorrowDays','currency'],
  ActivityLogs: ['id','timestamp','action','details','user'],
};

function getSS() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SPREADSHEET_ID');
  let ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('RIBATH Library DB');
    props.setProperty('SPREADSHEET_ID', ss.getId());
  }
  return ss;
}

function ensureSheets(ss) {
  Object.keys(SHEETS).forEach(function(name) {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
    } else if (sh.getLastRow() === 0) {
      sh.appendRow(SHEETS[name]);
      sh.setFrozenRows(1);
    }
  });
  const sh = ss.getSheetByName('Settings');
  if (sh.getLastRow() < 2) sh.appendRow(['RIBATH Library', 5, 14, '₹']);
  const ush = ss.getSheetByName('Users');
  if (ush.getLastRow() < 2) {
    const adminPass = PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD') || 'chairman';
    ush.appendRow([uid('usr'), 'chairman', hash(adminPass), 'admin', 'Chairman of Library', new Date().toISOString()]);
  }
  const csh = ss.getSheetByName('Categories');
  if (csh.getLastRow() < 2) {
    ['Fiction','Non-Fiction','Science','History','Computer Science'].forEach(function(n) { csh.appendRow([uid('cat'), n]); });
  }
  // migrate Books sheet to add bookNo column if missing
  const bsh = ss.getSheetByName('Books');
  const bheaders = bsh.getRange(1,1,1,bsh.getLastColumn()).getValues()[0].map(String);
  if (bheaders.indexOf('bookNo') === -1) {
    const idx = bheaders.indexOf('name');
    const col = idx >= 0 ? idx + 1 : 2; // 1-based column of 'name'
    bsh.insertColumnBefore(col);
    bsh.getRange(1, col).setValue('bookNo');
  }
  // migrate paid fines
  const fpsh = ss.getSheetByName('FinePayments');
  if (fpsh.getLastRow() < 2) {
    const fines = sheetToObjects('Fines', ss);
    const students = sheetToObjects('Students', ss);
    fines.forEach(function(f) {
      if (f.paid === true || f.paid === 'TRUE' || f.paid === 'true') {
        const st = students.find(function(s){ return String(s.id) === String(f.studentId); });
        appendObject('FinePayments', {
          PaymentID: uid('pay'), FineID: f.id, StudentID: f.studentId, EDID: st ? st.edId : '',
          TransactionID: f.transactionId, Amount: Number(f.amount) || 0, PaymentMethod: 'Cash',
          PaymentDate: f.paidAt ? String(f.paidAt).slice(0,10) : new Date().toISOString().slice(0,10),
          Reference: 'Migrated', Notes: 'Migrated from existing paid fine', CollectedBy: 'system',
          CreatedAt: f.paidAt || new Date().toISOString(),
        }, ss);
      }
    });
  }
}

function ensureDB(ss) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DB_INIT') === '1') return;
  ensureSheets(ss);
  props.setProperty('DB_INIT', '1');
}

function uid(prefix) { return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,8); }
function hash(s) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return digest.map(function(b){ return ('0'+(b & 0xFF).toString(16)).slice(-2); }).join('');
}

function normDate(v) { if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd'); return v; }

function sheetToObjects(name, ss) {
  if (!ss) ss = getSS();
  const sh = ss.getSheetByName(name);
  if (!sh) return [];
  const data = sh.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0].map(String);
  const out = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(function(c){ return c === '' || c === null; })) continue;
    const obj = {};
    headers.forEach(function(h, j){ obj[h] = normDate(row[j]); });
    out.push(obj);
  }
  return out;
}

function findRowById(sh, id) {
  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const idCol = headers.indexOf('id');
  const keyCol = idCol >= 0 ? idCol : 0;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][keyCol]) === String(id)) return { row: i + 1, headers: headers };
  }
  return null;
}

// For FinePayments, id column is PaymentID (index 0)
function findRowByCol(sh, colName, value) {
  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);
  const col = headers.indexOf(colName);
  if (col < 0) return null;
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][col]) === String(value)) return { row: i + 1, headers: headers };
  }
  return null;
}

function appendObject(name, obj, ss) {
  if (!ss) ss = getSS();
  const sh = ss.getSheetByName(name);
  const headers = sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  const row = headers.map(function(h){ return obj[h] !== undefined ? obj[h] : ''; });
  sh.appendRow(row);
}



// ---------- Session ----------
function createSession(user) {
  const token = uid('tok');
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify({ userId: user.id, role: user.role, username: user.username, name: user.name }), 21600);
  return token;
}
function getSession(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('sess_' + token);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
function requireAuth(token, roles) {
  const s = getSession(token);
  if (!s) throw new Error('Unauthorized');
  if (roles && roles.indexOf(s.role) === -1) throw new Error('Forbidden');
  return s;
}

// ---------- doPost ----------
function doPost(e) {
  const start = Date.now();
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) { body = {}; }
  const action = body.action;
  const token = body.token;
  const ss = getSS();
  ensureDB(ss);
  let result;
  try {
    switch (action) {
      case 'login': result = actionLogin(body.username, body.password); break;
      case 'logout': result = actionLogout(token); break;
      case 'getSettings': requireAuth(token); result = { settings: actionGetSettings(ss) }; break;
      case 'saveSettings': { requireAuth(token, ['admin']); result = { settings: actionSaveSettings(body.settings, ss) }; } break;
      case 'listCategories': requireAuth(token); result = { categories: actionListCategories(ss) }; break;
      case 'addCategory': requireAuth(token); result = { category: actionAddCategory(body.name, ss) }; break;
      case 'updateCategory': requireAuth(token); result = { category: actionUpdateCategory(body.id, body.name, ss) }; break;
      case 'deleteCategory': requireAuth(token); result = actionDeleteCategory(body.id, ss); break;
      case 'listStudents': requireAuth(token); result = { students: actionListStudents(ss) }; break;
      case 'addStudent': requireAuth(token); result = { student: actionAddStudent(body.student, ss) }; break;
      case 'updateStudent': requireAuth(token); result = { student: actionUpdateStudent(body.id, body.student, ss) }; break;
      case 'deleteStudent': requireAuth(token, ['admin']); result = actionDeleteStudent(body.id, ss); break;
      case 'listBooks': requireAuth(token); result = { books: actionListBooks(ss) }; break;
      case 'addBook': requireAuth(token); result = { book: actionAddBook(body.book, ss) }; break;
      case 'updateBook': requireAuth(token); result = { book: actionUpdateBook(body.id, body.book, ss) }; break;
      case 'deleteBook': requireAuth(token, ['admin']); result = actionDeleteBook(body.id, ss); break;
      case 'listTransactions': requireAuth(token); result = { transactions: actionListTransactions(ss) }; break;
      case 'issueBook': { const s = requireAuth(token); result = { transaction: actionIssueBook(body.studentId, body.bookId, body.issueDate, body.dueDate, s, ss) }; } break;
      case 'returnBook': { const s = requireAuth(token); result = { transaction: actionReturnBook(body.transactionId, body.returnDate, s, ss) }; } break;
      case 'deleteTransaction': { const s = requireAuth(token, ['admin']); result = actionDeleteTransaction(body.id, s, ss); } break;
      case 'deleteAllStudents': { const s = requireAuth(token, ['admin']); result = actionDeleteAllStudents(s, ss); } break;
      case 'deleteAllBooks': { const s = requireAuth(token, ['admin']); result = actionDeleteAllBooks(s, ss); } break;
      case 'listFines': requireAuth(token); result = { fines: actionListFines(ss) }; break;
      case 'payFine': requireAuth(token); result = { fine: actionPayFine(body.fineId, ss) }; break;
      case 'listActivity': requireAuth(token); result = { activity: actionListActivity(ss) }; break;
      case 'getDashboard': requireAuth(token); result = { stats: actionGetDashboard(ss) }; break;
      case 'collectFinePayment': { const s = requireAuth(token); result = actionCollectFinePayment(body.fineId, body.amount, body.method, body.date, body.reference, body.notes, s, ss); } break;
      case 'listFinePayments': requireAuth(token); result = { payments: actionListFinePayments(body.filters || body || {}, ss) }; break;
      case 'getFine': requireAuth(token); result = actionGetFine(body.fineId, ss); break;
      case 'getPaymentReceipt': requireAuth(token); result = actionGetPaymentReceipt(body.paymentId, ss); break;
      default: throw new Error('Unknown action: ' + action);
    }
  } catch (err) {
    result = { error: String(err.message || err) };
  }
  const out = ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
  // timing log
  try { Logger.log('action=' + action + ' ms=' + (Date.now() - start)); } catch (e) {}
  return out;
}
function doGet(e) { return doPost({ postData: { contents: JSON.stringify(e.parameter || {}) } }); }

// ---------- helpers ----------
function actionLogin(username, password) {
  if (!username || !password) throw new Error('Missing credentials');
  const ss = getSS();
  const users = sheetToObjects('Users', ss);
  const u = users.find(function(x){ return x.username === username; });
  if (!u) throw new Error('Invalid credentials');
  if (String(u.passwordHash) !== hash(password)) throw new Error('Invalid credentials');
  const token = createSession(u);
  return { user: { id: u.id, username: u.username, role: u.role, name: u.name }, token: token };
}
function actionLogout(token) {
  const cache = CacheService.getScriptCache();
  if (token) cache.remove('sess_' + token);
  return { ok: true };
}
function actionGetSettings(ss) {
  const rows = sheetToObjects('Settings', ss);
  const r = rows[0] || {};
  return { libraryName: r.libraryName || 'RIBATH Library', finePerDay: Number(r.finePerDay || 0), defaultBorrowDays: Number(r.defaultBorrowDays || 14), currency: r.currency || '₹' };
}
function actionSaveSettings(s, ss) {
  if (!s) throw new Error('Missing settings');
  const sh = ss.getSheetByName('Settings');
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  sh.appendRow([s.libraryName, Number(s.finePerDay), Number(s.defaultBorrowDays), s.currency]);
  logActivity('Settings updated', 'Library settings saved', 'system', ss);
  return actionGetSettings(ss);
}
function actionListCategories(ss) { return sheetToObjects('Categories', ss).map(function(c){ return { id: c.id, name: c.name }; }); }
function actionAddCategory(name, ss) {
  if (!name || !String(name).trim()) throw new Error('Category name required');
  const cats = actionListCategories(ss);
  if (cats.some(function(c){ return String(c.name).toLowerCase() === String(name).trim().toLowerCase(); })) throw new Error('Category already exists');
  const c = { id: uid('cat'), name: String(name).trim() };
  appendObject('Categories', c, ss);
  logActivity('Category added', c.name, 'system', ss);
  return c;
}
function actionUpdateCategory(id, name, ss) {
  if (!id || !name) throw new Error('Missing fields');
  const sh = ss.getSheetByName('Categories');
  const found = findRowById(sh, id);
  if (!found) throw new Error('Not found');
  const oldName = sh.getRange(found.row, 2).getValue();
  const books = sheetToObjects('Books', ss);
  books.forEach(function(b) { if (String(b.category) === String(oldName)) updateObject('Books', b.id, { category: name }, null, ss); });
  updateObject('Categories', id, { name: name }, null, ss);
  logActivity('Category updated', oldName + ' -> ' + name, 'system', ss);
  return { id: id, name: name };
}
function actionDeleteCategory(id, ss) {
  const sh = ss.getSheetByName('Categories');
  const found = findRowById(sh, id);
  if (!found) throw new Error('Not found');
  const name = sh.getRange(found.row, 2).getValue();
  const books = sheetToObjects('Books', ss);
  if (books.some(function(b){ return String(b.category) === String(name); })) throw new Error('Category in use by books');
  deleteRowById('Categories', id);
  logActivity('Category deleted', name, 'system', ss);
  return { ok: true };
}
function actionListStudents(ss) { return sheetToObjects('Students', ss); }
function actionAddStudent(st, ss) {
  if (!st || !st.name || !st.edId) throw new Error('Name and Student ID required');
  const edId = String(st.edId).trim();
  if (!/^[0-9]+$/.test(edId) || Number(edId) <= 0) throw new Error('Student ID must be a positive number');
  const students = sheetToObjects('Students', ss);
  if (students.some(function(x){ return String(x.edId).trim() === edId; })) throw new Error('Student ID already exists');
  st.edId = edId;
  const now = new Date().toISOString();
  const obj = { id: uid('stu'), name: st.name, batch: st.batch || '', edId: st.edId, createdAt: now, updatedAt: now };
  appendObject('Students', obj, ss);
  logActivity('Student added', obj.name + ' (' + obj.edId + ')', 'system', ss);
  return obj;
}
function actionUpdateStudent(id, st, ss) {
  const sh = ss.getSheetByName('Students');
  const found = findRowById(sh, id);
  if (!found) throw new Error('Not found');
  if (st.edId) {
    const edId = String(st.edId).trim();
    if (!/^[0-9]+$/.test(edId) || Number(edId) <= 0) throw new Error('Student ID must be a positive number');
    const students = sheetToObjects('Students', ss);
    if (students.some(function(x){ return String(x.edId).trim() === edId && String(x.id) !== String(id); })) throw new Error('Student ID already exists');
    st.edId = edId;
  }
  const patch = {};
  ['name','batch','edId'].forEach(function(k){ if (st[k] !== undefined) patch[k] = st[k]; });
  patch.updatedAt = new Date().toISOString();
  updateObject('Students', id, patch, null, ss);
  logActivity('Student updated', st.name || id, 'system', ss);
  const rows = sheetToObjects('Students', ss);
  return rows.find(function(x){ return String(x.id) === String(id); });
}
function actionDeleteStudent(id, ss) {
  const txns = sheetToObjects('Transactions', ss);
  if (txns.some(function(t){ return String(t.studentId) === String(id) && t.status !== 'returned'; })) throw new Error('Student has active borrows');
  const st = sheetToObjects('Students', ss).find(function(x){ return String(x.id) === String(id); });
  deleteRowById('Students', id);
  logActivity('Student deleted', st ? st.name : id, 'system', ss);
  return { ok: true };
}
function actionListBooks(ss) { return sheetToObjects('Books', ss); }
function actionAddBook(b, ss) {
  if (!b || !b.name) throw new Error('Missing fields');
  const bookNo = String(b.bookNo || '').trim();
  if (bookNo) {
    if (!/^[A-Z]+0*[1-9][0-9]*$/.test(bookNo)) throw new Error('Invalid Book No format');
    const books = sheetToObjects('Books', ss);
    if (books.some(function(x){ return String(x.bookNo || '').trim() === bookNo; })) throw new Error('Book No already exists');
  }
  const rate = Number(b.rate);
  const total = Number(b.totalQty);
  if (isNaN(rate) || rate < 0) throw new Error('Invalid price');
  if (isNaN(total) || total < 0) throw new Error('Invalid quantity');
  const avail = b.availableQty === undefined ? total : Number(b.availableQty);
  if (isNaN(avail) || avail < 0 || avail > total) throw new Error('Invalid available quantity');
  const now = new Date().toISOString();
  const obj = { id: uid('bk'), bookNo: bookNo, name: b.name, author: b.author || '', category: b.category || '', publisher: b.publisher || '', rate: rate, totalQty: total, availableQty: avail, createdAt: now, updatedAt: now };
  appendObject('Books', obj, ss);
  logActivity('Book added', obj.name, 'system', ss);
  return obj;
}
function actionUpdateBook(id, b, ss) {
  const cur = sheetToObjects('Books', ss).find(function(x){ return String(x.id) === String(id); });
  if (!cur) throw new Error('Not found');
  if (b.bookNo !== undefined) {
    const bn = String(b.bookNo || '').trim();
    if (bn && !/^[A-Z]+0*[1-9][0-9]*$/.test(bn)) throw new Error('Invalid Book No format');
    const books = sheetToObjects('Books', ss);
    if (bn && books.some(function(x){ return String(x.id) !== String(id) && String(x.bookNo || '').trim() === bn; })) throw new Error('Book No already exists');
  }
  const borrowed = Number(cur.totalQty) - Number(cur.availableQty);
  if (b.totalQty !== undefined && Number(b.totalQty) < borrowed) throw new Error('Total cannot be less than borrowed count');
  const patch = {};
  ['bookNo','name','author','category','publisher'].forEach(function(k){ if (b[k] !== undefined) patch[k] = (k === 'bookNo') ? String(b[k]).trim() : b[k]; });
  if (b.rate !== undefined) patch.rate = Number(b.rate);
  if (b.totalQty !== undefined) patch.totalQty = Number(b.totalQty);
  if (b.availableQty !== undefined) {
    let av = Number(b.availableQty);
    const tot = patch.totalQty !== undefined ? patch.totalQty : Number(cur.totalQty);
    if (av > tot) av = tot;
    if (av < 0) av = 0;
    patch.availableQty = av;
  }
  patch.updatedAt = new Date().toISOString();
  updateObject('Books', id, patch, null, ss);
  logActivity('Book updated', b.name || id, 'system', ss);
  const rows = sheetToObjects('Books', ss);
  return rows.find(function(x){ return String(x.id) === String(id); });
}
function actionDeleteBook(id, ss) {
  const txns = sheetToObjects('Transactions', ss);
  if (txns.some(function(t){ return String(t.bookId) === String(id) && t.status !== 'returned'; })) throw new Error('Book has active issues');
  const b = sheetToObjects('Books', ss).find(function(x){ return String(x.id) === String(id); });
  deleteRowById('Books', id);
  logActivity('Book deleted', b ? b.name : id, 'system', ss);
  return { ok: true };
}
function actionListTransactions(ss) {
  const txns = sheetToObjects('Transactions', ss);
  const today = new Date().toISOString().slice(0,10);
  txns.forEach(function(t) {
    t.issueDate = String(t.issueDate).slice(0,10);
    t.dueDate = String(t.dueDate).slice(0,10);
    if (t.returnDate) t.returnDate = String(t.returnDate).slice(0,10);
    if (t.status === 'issued' && t.dueDate < today) t.status = 'overdue';
    if (isNaN(Number(t.fine))) { t.fine = 0; } else { t.fine = Number(t.fine); }
    // recalc late returns with 0 fine
    if (t.status === 'returned' && t.returnDate && t.dueDate && Number(t.fine) === 0 && t.returnDate > t.dueDate) {
      const settings = actionGetSettings(ss);
      const due = new Date(t.dueDate + 'T00:00:00').getTime();
      const ret = new Date(t.returnDate + 'T00:00:00').getTime();
      if (!isNaN(due) && !isNaN(ret)) {
        const days = Math.max(0, Math.round((ret - due) / (1000*60*60*24)));
        const f = days * Number(settings.finePerDay || 0);
        if (f > 0) {
          t.fine = f;
          try { updateObject('Transactions', t.id, { fine: f }, null, ss); } catch (e) {}
          const fines = sheetToObjects('Fines', ss);
          if (!fines.some(function(x){ return String(x.transactionId) === String(t.id); })) {
            appendObject('Fines', { id: uid('fine'), transactionId: t.id, studentId: t.studentId, amount: f, paid: false, createdAt: new Date().toISOString(), paidAt: '' }, ss);
          }
        }
      }
    }
  });
  return txns;
}
function actionIssueBook(studentId, bookId, issueDate, dueDate, session, ss) {
  const books = sheetToObjects('Books', ss);
  const book = books.find(function(b){ return String(b.id) === String(bookId); });
  if (!book) throw new Error('Book not found');
  if (Number(book.availableQty) <= 0) throw new Error('Book unavailable');
  const students = sheetToObjects('Students', ss);
  const student = students.find(function(s){ return String(s.id) === String(studentId); });
  if (!student) throw new Error('Student not found');
  const now = new Date().toISOString();
  const t = { id: uid('txn'), studentId: studentId, bookId: bookId, issueDate: String(issueDate).slice(0,10), dueDate: String(dueDate).slice(0,10), returnDate: '', status: 'issued', fine: 0, createdAt: now };
  appendObject('Transactions', t, ss);
  updateObject('Books', bookId, { availableQty: Number(book.availableQty) - 1 }, null, ss);
  logActivity('Book issued', book.name + ' to ' + student.name, (session && session.username) || 'system', ss);
  return t;
}
function actionReturnBook(transactionId, returnDate, session, ss) {
  const txns = sheetToObjects('Transactions', ss);
  const t = txns.find(function(x){ return String(x.id) === String(transactionId); });
  if (!t) throw new Error('Transaction not found');
  if (t.status === 'returned') throw new Error('Already returned');
  if (!returnDate || isNaN(new Date(String(returnDate).slice(0,10) + 'T00:00:00').getTime())) returnDate = new Date().toISOString().slice(0,10);
  const rd = String(returnDate).slice(0,10);
  const settings = actionGetSettings(ss);
  const books = sheetToObjects('Books', ss);
  const book = books.find(function(b){ return String(b.id) === String(t.bookId); });
  const dueStr = String(t.dueDate).slice(0,10);
  const due = new Date(dueStr + 'T00:00:00').getTime();
  const ret = new Date(rd + 'T00:00:00').getTime();
  let overdueDays = 0;
  if (!isNaN(due) && !isNaN(ret)) overdueDays = Math.max(0, Math.round((ret - due) / (1000*60*60*24)));
  const fine = overdueDays * Number(settings.finePerDay || 0);
  updateObject('Transactions', transactionId, { returnDate: rd, status: 'returned', fine: fine }, null, ss);
  if (book) {
    let newAvail = Number(book.availableQty) + 1;
    if (newAvail > Number(book.totalQty)) newAvail = Number(book.totalQty);
    updateObject('Books', t.bookId, { availableQty: newAvail }, null, ss);
  }
  if (fine > 0) {
    appendObject('Fines', { id: uid('fine'), transactionId: transactionId, studentId: t.studentId, amount: fine, paid: false, createdAt: new Date().toISOString(), paidAt: '' }, ss);
  }
  const students = sheetToObjects('Students', ss);
  const student = students.find(function(s){ return String(s.id) === String(t.studentId); });
  logActivity('Book returned', (book ? book.name : t.bookId) + ' by ' + (student ? student.name : t.studentId) + (fine > 0 ? ' (fine ' + fine + ')' : ''), (session && session.username) || 'system', ss);
  const rows = sheetToObjects('Transactions', ss);
  const out = rows.find(function(x){ return String(x.id) === String(transactionId); });
  if (out) { out.issueDate = String(out.issueDate).slice(0,10); out.dueDate = String(out.dueDate).slice(0,10); out.returnDate = String(out.returnDate).slice(0,10); out.fine = Number(out.fine) || 0; }
  return out;
}
function actionDeleteTransaction(id, session, ss) {
  const txns = sheetToObjects('Transactions', ss);
  const t = txns.find(function(x){ return String(x.id) === String(id); });
  if (!t) throw new Error('Transaction not found');
  // restore book availability if not returned
  if (t.status !== 'returned') {
    const books = sheetToObjects('Books', ss);
    const book = books.find(function(b){ return String(b.id) === String(t.bookId); });
    if (book) {
      let av = Number(book.availableQty) + 1;
      if (av > Number(book.totalQty)) av = Number(book.totalQty);
      updateObject('Books', t.bookId, { availableQty: av }, null, ss);
    }
  }
  // delete related fines and payments
  const fines = sheetToObjects('Fines', ss).filter(function(f){ return String(f.transactionId) === String(id); });
  fines.forEach(function(f) {
    const pays = sheetToObjects('FinePayments', ss).filter(function(p){ return String(p.FineID) === String(f.id); });
    pays.forEach(function(p){ deleteRowByCol('FinePayments', 'PaymentID', p.PaymentID, ss); });
    deleteRowById('Fines', f.id, ss);
  });
  deleteRowById('Transactions', id, ss);
  logActivity('Transaction deleted', id, (session && session.username) || 'system', ss);
  return { ok: true };
}

function actionDeleteAllStudents(session, ss) {
  const txns = sheetToObjects('Transactions', ss);
  if (txns.some(function(t){ return t.status !== 'returned'; })) throw new Error('Cannot delete: active borrows exist');
  const students = sheetToObjects('Students', ss);
  const ids = students.map(function(s){ return s.id; });
  const fines = sheetToObjects('Fines', ss).filter(function(f){ return ids.indexOf(f.studentId) !== -1; });
  fines.forEach(function(f) {
    const pays = sheetToObjects('FinePayments', ss).filter(function(p){ return String(p.FineID) === String(f.id); });
    pays.forEach(function(p){ deleteRowByCol('FinePayments', 'PaymentID', p.PaymentID, ss); });
    deleteRowById('Fines', f.id, ss);
  });
  const sh = ss.getSheetByName('Students');
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  logActivity('All students deleted', students.length + ' students', (session && session.username) || 'system', ss);
  return { deleted: students.length };
}
function actionDeleteAllBooks(session, ss) {
  const txns = sheetToObjects('Transactions', ss);
  if (txns.some(function(t){ return t.status !== 'returned'; })) throw new Error('Cannot delete: active issues exist');
  const books = sheetToObjects('Books', ss);
  const sh = ss.getSheetByName('Books');
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  logActivity('All books deleted', books.length + ' books', (session && session.username) || 'system', ss);
  return { deleted: books.length };
}

function actionListFines(ss) {
  return sheetToObjects('Fines', ss).map(function(f) {
    if (isNaN(Number(f.amount))) f.amount = 0; else f.amount = Number(f.amount);
    return f;
  });
}
function actionPayFine(fineId, ss) {
  const f = sheetToObjects('Fines', ss).find(function(x){ return String(x.id) === String(fineId); });
  if (!f) throw new Error('Fine not found');
  updateObject('Fines', fineId, { paid: true, paidAt: new Date().toISOString() }, null, ss);
  logActivity('Fine paid', String(f.amount), 'system', ss);
  const rows = sheetToObjects('Fines', ss);
  return rows.find(function(x){ return String(x.id) === String(fineId); });
}
function actionListActivity(ss) {
  return sheetToObjects('ActivityLogs', ss).sort(function(a,b){ return String(b.timestamp).localeCompare(String(a.timestamp)); }).slice(0, 50);
}
function logActivity(action, details, user, ss) {
  try {
    if (!ss) ss = getSS();
    appendObject('ActivityLogs', { id: uid('act'), timestamp: new Date().toISOString(), action: action, details: details, user: user || 'system' }, ss);
  } catch (e) {}
}
function actionGetDashboard(ss) {
  const students = sheetToObjects('Students', ss);
  const books = sheetToObjects('Books', ss);
  const txnsRaw = sheetToObjects('Transactions', ss);
  const today = new Date().toISOString().slice(0,10);
  const txns = txnsRaw.map(function(t) {
    t.issueDate = String(t.issueDate).slice(0,10);
    t.dueDate = String(t.dueDate).slice(0,10);
    if (t.returnDate) t.returnDate = String(t.returnDate).slice(0,10);
    if (t.status === 'issued' && t.dueDate < today) t.status = 'overdue';
    if (isNaN(Number(t.fine))) t.fine = 0; else t.fine = Number(t.fine);
    return t;
  });
  const fines = sheetToObjects('Fines', ss).map(function(f) {
    if (isNaN(Number(f.amount))) f.amount = 0; else f.amount = Number(f.amount);
    return f;
  });
  const totalStudents = students.length;
  const totalBooks = books.reduce(function(a,b){ return a + (Number(b.totalQty) || 0); }, 0);
  const availableBooks = books.reduce(function(a,b){ return a + (Number(b.availableQty) || 0); }, 0);
  const borrowedBooks = txns.filter(function(t){ return t.status !== 'returned'; }).length;
  const overdueBooks = txns.filter(function(t){ return t.status === 'overdue'; }).length;
  const totalFinesCollected = fines.filter(function(f){ return f.paid === true || f.paid === 'TRUE' || f.paid === 'true'; }).reduce(function(a,f){ return a + (Number(f.amount) || 0); }, 0);
  const pendingFines = fines.filter(function(f){ return !(f.paid === true || f.paid === 'TRUE' || f.paid === 'true'); }).reduce(function(a,f){ return a + (Number(f.amount) || 0); }, 0);
  return {
    totalStudents: totalStudents, totalBooks: totalBooks, availableBooks: availableBooks,
    borrowedBooks: borrowedBooks, overdueBooks: overdueBooks, totalFinesCollected: totalFinesCollected,
    pendingFines: pendingFines, recentActivities: actionListActivity(ss).slice(0, 8),
  };
}

// ---------- Fine Payments ----------
function actionCollectFinePayment(fineId, amount, method, date, reference, notes, session, ss) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const fines = sheetToObjects('Fines', ss);
    const fine = fines.find(function(f){ return String(f.id) === String(fineId); });
    if (!fine) throw new Error('Fine not found');
    const students = sheetToObjects('Students', ss);
    const student = students.find(function(s){ return String(s.id) === String(fine.studentId); });
    if (!student) throw new Error('Student not found');
    const txns = sheetToObjects('Transactions', ss);
    const txn = txns.find(function(t){ return String(t.id) === String(fine.transactionId); });
    const books = sheetToObjects('Books', ss);
    const book = txn ? books.find(function(b){ return String(b.id) === String(txn.bookId); }) : null;
    const amt = Number(amount);
    if (isNaN(amt) || amt <= 0) throw new Error('Amount must be positive');
    const payments = sheetToObjects('FinePayments', ss).filter(function(p){ return String(p.FineID) === String(fineId); });
    let paidSoFar = payments.reduce(function(a,p){ return a + (Number(p.Amount) || 0); }, 0);
    if (paidSoFar === 0 && (fine.paid === true || fine.paid === 'TRUE' || fine.paid === 'true')) {
      paidSoFar = Number(fine.amount) || 0;
    }
    const total = Number(fine.amount) || 0;
    const remaining = total - paidSoFar;
    if (amt > remaining + 0.0001) throw new Error('Amount exceeds outstanding balance');
    const paymentId = uid('pay');
    const paymentDate = date ? String(date).slice(0,10) : new Date().toISOString().slice(0,10);
    const methodVal = method || 'Cash';
    appendObject('FinePayments', {
      PaymentID: paymentId, FineID: fineId, StudentID: fine.studentId, EDID: student.edId,
      TransactionID: fine.transactionId, Amount: amt, PaymentMethod: methodVal, PaymentDate: paymentDate,
      Reference: reference || '', Notes: notes || '',
      CollectedBy: (session && (session.name || session.username)) || 'system',
      CreatedAt: new Date().toISOString(),
    }, ss);
    const newPaid = paidSoFar + amt;
    const newRemaining = total - newPaid;
    const isPaid = newRemaining <= 0.0001;
    updateObject('Fines', fineId, { paid: isPaid, paidAt: isPaid ? new Date().toISOString() : (fine.paidAt || '') }, null, ss);
    logActivity('Fine payment collected', student.name + ' paid ' + amt, (session && session.username) || 'system', ss);
    return {
      payment: { paymentId: paymentId, amount: amt, method: methodVal, date: paymentDate },
      fine: { id: fineId, total: total, paid: newPaid, remaining: Math.max(0, newRemaining), status: isPaid ? 'PAID' : (newPaid > 0 ? 'PARTIALLY_PAID' : 'UNPAID') },
      student: { id: student.id, name: student.name, edId: student.edId },
      transaction: txn, book: book,
    };
  } finally {
    lock.releaseLock();
  }
}
function actionListFinePayments(filters, ss) {
  filters = filters || {};
  const students = sheetToObjects('Students', ss);
  let pays = sheetToObjects('FinePayments', ss).map(function(p) {
    const st = students.find(function(s){ return String(s.id) === String(p.StudentID); });
    return {
      paymentId: p.PaymentID, fineId: p.FineID, studentId: p.StudentID, edId: p.EDID,
      transactionId: p.TransactionID, amount: Number(p.Amount) || 0, method: p.PaymentMethod,
      date: String(p.PaymentDate).slice(0,10), reference: p.Reference, notes: p.Notes,
      collectedBy: p.CollectedBy, createdAt: p.CreatedAt, studentName: st ? st.name : '',
    };
  });
  if (filters.q) {
    const q = String(filters.q).toLowerCase();
    pays = pays.filter(function(p) { return (p.paymentId + ' ' + p.studentName + ' ' + p.edId + ' ' + p.method).toLowerCase().indexOf(q) !== -1; });
  }
  if (filters.method) pays = pays.filter(function(p){ return p.method === filters.method; });
  if (filters.from) pays = pays.filter(function(p){ return p.date >= String(filters.from).slice(0,10); });
  if (filters.to) pays = pays.filter(function(p){ return p.date <= String(filters.to).slice(0,10); });
  pays.sort(function(a,b){ return String(b.createdAt).localeCompare(String(a.createdAt)); });
  return pays;
}
function actionGetFine(fineId, ss) {
  const fines = sheetToObjects('Fines', ss);
  const fine = fines.find(function(f){ return String(f.id) === String(fineId); });
  if (!fine) throw new Error('Fine not found');
  const students = sheetToObjects('Students', ss);
  const student = students.find(function(s){ return String(s.id) === String(fine.studentId); });
  const txns = sheetToObjects('Transactions', ss);
  const txn = txns.find(function(t){ return String(t.id) === String(fine.transactionId); });
  const books = sheetToObjects('Books', ss);
  const book = txn ? books.find(function(b){ return String(b.id) === String(txn.bookId); }) : null;
  const payments = sheetToObjects('FinePayments', ss).filter(function(p){ return String(p.FineID) === String(fineId); }).map(function(p){
    return { paymentId: p.PaymentID, amount: Number(p.Amount)||0, method: p.PaymentMethod, date: String(p.PaymentDate).slice(0,10), reference: p.Reference, notes: p.Notes, collectedBy: p.CollectedBy, createdAt: p.CreatedAt };
  });
  let paidSoFar = payments.reduce(function(a,p){ return a + p.amount; }, 0);
  if (paidSoFar === 0 && (fine.paid === true || fine.paid === 'TRUE' || fine.paid === 'true')) {
    paidSoFar = Number(fine.amount) || 0;
  }
  const total = Number(fine.amount) || 0;
  const status = paidSoFar >= total - 0.0001 ? 'PAID' : (paidSoFar > 0 ? 'PARTIALLY_PAID' : 'UNPAID');
  return { fine: fine, student: student, transaction: txn, book: book, payments: payments, total: total, paid: paidSoFar, remaining: Math.max(0, total - paidSoFar), status: status };
}
function actionGetPaymentReceipt(paymentId, ss) {
  const pays = sheetToObjects('FinePayments', ss);
  const p = pays.find(function(x){ return String(x.PaymentID) === String(paymentId); });
  if (!p) throw new Error('Payment not found');
  const fineData = actionGetFine(p.FineID, ss);
  const settings = actionGetSettings(ss);
  return {
    receiptNumber: p.PaymentID, libraryName: settings.libraryName, currency: settings.currency,
    payment: { paymentId: p.PaymentID, amount: Number(p.Amount)||0, method: p.PaymentMethod, date: String(p.PaymentDate).slice(0,10), reference: p.Reference, notes: p.Notes, collectedBy: p.CollectedBy, createdAt: p.CreatedAt },
    student: fineData.student, fine: { total: fineData.total, paid: fineData.paid, remaining: fineData.remaining },
    transaction: fineData.transaction, book: fineData.book,
  };
}

function updateObject(name, id, patch, idCol, ss) {
  if (!ss) ss = getSS();
  const sh = ss.getSheetByName(name);
  let found;
  if (name === 'FinePayments') found = findRowByCol(sh, idCol || 'PaymentID', id);
  else found = findRowById(sh, id);
  if (!found) throw new Error('Not found');
  const headers = found.headers;
  headers.forEach(function(h, j) {
    if (patch[h] !== undefined) sh.getRange(found.row, j + 1).setValue(patch[h]);
  });
}

function deleteRowById(name, id, ss) {
  if (!ss) ss = getSS();
  const sh = ss.getSheetByName(name);
  const found = findRowById(sh, id);
  if (!found) throw new Error('Not found');
  sh.deleteRow(found.row);
}
function deleteRowByCol(name, colName, value, ss) {
  if (!ss) ss = getSS();
  const sh = ss.getSheetByName(name);
  const found = findRowByCol(sh, colName, value);
  if (!found) return;
  sh.deleteRow(found.row);
}