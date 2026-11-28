# RIBATH Library Management System

Full-stack library management app with a React frontend and a Google Apps Script + Google Sheets backend.

## Project structure

- `src/` — React + Vite + Tailwind frontend
- `backend/Code.gs` — Google Apps Script backend (database layer)
- Demo mode (default) stores data in the browser via `localStorage` so all features work without a backend.

## Run the frontend locally

```bash
cd ribath-library
npm install
npm run dev
```

Open http://localhost:5173. Sign in with `chairman` / `chairman`.

## Connect to Google Sheets (backend)

### 1. Create the Apps Script project

1. Go to https://script.google.com and create a new project.
2. Delete the default `Code.gs` content and paste the entire contents of `backend/Code.gs`.
3. (Optional) Set Script Properties:
   - `SPREADSHEET_ID` — an existing Google Sheet ID. If omitted, a new spreadsheet is created automatically.
   - `ADMIN_PASSWORD` — initial admin password. Defaults to `admin`.

### 2. Authorize

Run the function `getSS` once from the Apps Script editor (Run ▶) and authorize the required permissions (Spreadsheet, Cache, Properties).

### 3. Deploy as Web App

1. Deploy ▶ New deployment ▶ Type: **Web app**.
2. Execute as: **Me**.
3. Who has access: **Anyone**.
4. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`).

### 4. Connect the frontend

1. Open the app → Settings → Backend Connection.
2. Set Mode to **Remote (Google Apps Script)**.
3. Paste the Web App URL.
4. Save Connection, then sign out and sign in again (credentials are validated by the backend).

The backend creates these sheets automatically: `Students`, `Books`, `Categories`, `Transactions`, `Fines`, `Settings`, `ActivityLogs`, `Users`.

## Security notes

- No Google credentials are stored in frontend code.
- All database operations go through the Apps Script Web App.
- Passwords are stored as SHA-256 hashes.
- Sessions use short-lived cache tokens.
- Role checks (Admin vs Librarian) are enforced on the backend.