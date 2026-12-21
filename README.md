# Groseri Kart — Indian Household Grocery & Price Tracker (Phase 2 — Bill-First AI Receipt Audit)

A self-hosted, mobile-first Progressive Web App (PWA) tailored for an Indian 4-member household to manage monthly bulk grocery shopping (specifically optimized for Reliance Smart, DMart, and local supermarkets).

---

## 🌟 Key Features

### 1. Tab 1: Kitchen Audit (`Audit`)
- Pre-shopping stock check 1–2 days before shopping.
- Items are **grouped by generic commodity** (e.g. one clean entry for `"Urad Dal"` with brand pills like `Premia`, `Tata Sampann`).
- Filter by kitchen zones: **Pantry**, **Spice Rack**, **Fridge**, **Cleaning & Utility**, **Bathroom**.
- Quick `+ / -` quantity stepper and 1-tap toggle to add/remove items from the active shopping list.
- Live search bar and "+ Add New Item" modal.

### 2. Tab 2: In-Store Shopping (`Shop`)
- Designed for one-handed thumb use inside supermarkets while pushing the cart.
- Store selector (`Reliance Smart`, `DMart`, `Local Supermarket`, `Other`).
- Live progress counter (e.g. `18 / 45 in cart`).
- **Brand Price History Comparison:** When looking at any item (e.g. `"Urad Dal"`), see previously paid unit prices across all brands and stores (e.g. `Tata Sampann @ Reliance Smart: ₹185/kg • Premia @ DMart: ₹158/kg`).
- **Quick Price Check:** Tap `₹` to input today's shelf price, immediately calculating color-coded unit price comparisons:
  - 🟢 **Green:** Cheaper than last time (e.g. `₹10/kg cheaper!`)
  - 🔴 **Red:** Costlier than last time (e.g. `₹15/kg higher`)
  - ⚪ **Gray:** Same price
- **Complete Trip Modal:** Summarizes cart, saves bill receipt, updates price memory across all items, and opens a fresh active trip.

### 3. Tab 3: Scan Bill — AI Receipt Audit (`Scan`) 📸 [Phase 2]
- **Bill-First Workflow:** Instead of manually maintaining products, upload 1–5 sequential overlapping photos of long supermarket bills.
- **Gemini 3.8 Flash Extraction:**
  - Stitches overlapping thermal receipt fragments.
  - Automatically extracts exact printed `raw_receipt_name`, cleans brand name (or `"Unbranded"`), normalizes `generic_name` (e.g., `"Wheat Flour"`, `"Urad Dal"`), quantity, unit, and final `net_price` charged after discounts.
- **Duplicate & Anomaly Detector:**
  - ⚠️ **Possible Duplicate Row:** Flags items with >85% string similarity or identical name & net price to catch accidental cashier double-scans.
  - 🔍 **Quantity Spike Check:** Flags items with `qty >= 3` or exceeding active trip planned quantities for user verification.
  - 🏷️ **Alias Matching:** Automatically matches uppercase thermal bill text (e.g. `"PREMIA URAD GOTA 1KG"`) to existing catalog items or tags them as `NEW SKU`.
- **Review & Confirm Step:**
  - Red alert card with 1-tap **"Remove Duplicate"** or **"Dismiss"** actions.
  - Editable cards for every extracted line item.
  - Sticky summary bar comparing line items sum vs. receipt total.
  - 1-tap **"Confirm & Save to Catalog"** updates the catalog, saves price memory, and marks the shopping trip completed.

### 4. Tab 4: Master Catalog (`Catalog`)
- Searchable and filterable database of brand-specific SKUs and generic commodities.
- Filter by category and kitchen zone.
- View price memory and recorded store for each brand.

### 5. Offline Supermarket Support
- PWA configured via `vite-plugin-pwa` with service worker asset caching and standalone display mode.
- Local caching of active shopping list and master items in `localStorage`.
- In-store offline updates queue mutations and auto-sync when `navigator.onLine` returns.

---

## 🏗️ Architecture & Tech Stack

- **Backend:** Python 3.11+ / FastAPI + SQLModel (SQLAlchemy + Pydantic) + SQLite with WAL mode (`PRAGMA journal_mode=WAL`).
- **AI Engine:** Google GenAI SDK (`google-genai`) with model `gemini-3.8-flash`.
- **Image Processing:** `Pillow` (resizes images to max 1600px width at JPEG 85 quality for fast uploads).
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS + `lucide-react` + `vite-plugin-pwa`.
- **Deployment:** Single-container Docker setup with multi-stage build (Node 20 build → Python 3.11-slim runtime).
- **Persistence:** SQLite database stored at `/data/grocery.db` and receipt images at `/data/receipts`.

---

## 🔑 Environment Configuration (.env)

The app supports reading `GEMINI_API_KEY` directly from a `.env` file in the project root:

1. Copy the example configuration:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and set your key:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key_here
   ```

*Note: You can also export `GEMINI_API_KEY` in your shell if you prefer.*

---

## 🚀 Running with Docker (Recommended)

1. Make sure your `.env` file contains your `GEMINI_API_KEY` (or export it in your shell):
   ```env
   GEMINI_API_KEY=your-gemini-api-key
   ```

2. Start with Docker Compose:
   ```bash
   docker compose up --build -d
   ```

3. Open your browser at:
   ```
   http://localhost:8000
   ```

---

## 💻 Local Development Setup

### Backend (FastAPI)
1. Ensure your `.env` file exists with `GEMINI_API_KEY` configured.
2. Run:
```powershell
# From project root (Windows PowerShell)
.\venv\Scripts\activate
uvicorn backend.main:app --reload --port 8000
```
*(On Linux/macOS: `source venv/bin/activate && uvicorn backend.main:app --reload --port 8000`)*

- Interactive Swagger API docs: `http://localhost:8000/docs`
- Health check & Gemini status: `http://localhost:8000/api/health`

### Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
- Vite dev server: `http://localhost:5173` (proxies `/api` to port 8000).

To build the frontend for production:
```bash
npm run build
```

---

## 📡 API Endpoints Overview

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/receipts/scan` | Upload 1–5 receipt photos, extract line items via Gemini 3.8 Flash, and run duplicate checks |
| `POST` | `/api/receipts/{audit_id}/confirm` | Confirm reviewed receipt, auto-populate brand SKUs & aliases, save trip |
| `GET` | `/api/receipts/{audit_id}` | Retrieve details of a receipt audit |
| `GET` | `/api/items` | List all master items with brand, generic_name, and price memory |
| `POST` | `/api/items` | Create a new master grocery item |
| `PUT` | `/api/items/{id}` | Update an existing master item |
| `DELETE` | `/api/items/{id}` | Delete a master item |
| `GET` | `/api/trips/active` | Get active shopping list with brand price comparison |
| `PUT` | `/api/trips/active` | Update active trip store name or date |
| `POST` | `/api/trips/active/items` | Add or update an item in the active trip |
| `PATCH` | `/api/trips/active/items/{id}` | Toggle in-cart status, quantity, or entered price paid |
| `DELETE` | `/api/trips/active/items/{id}` | Remove item from active trip |
| `POST` | `/api/trips/active/complete` | Complete active trip, archive bill, and open fresh active trip |
| `GET` | `/api/trips/history` | List completed historical trips |
| `GET` | `/api/health` | Service health status and Gemini configuration check |
