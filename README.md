# ResolveRAG

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen?style=for-the-badge)](https://resolve-4pijiktbf-rdx-fff1.vercel.app)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase%20%2B%20pgvector-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](LICENSE)

**A Retrieval-Augmented Generation (RAG)-Based Intelligent Grievance Management and Resolution System for Educational Institutions.**

---

## Live Demo

- **Frontend (Vercel):** https://resolve-4pijiktbf-rdx-fff1.vercel.app
- **Backend API (Render):** https://resolverag-backend-z5kq.onrender.com
- **Swagger Docs:** https://resolverag-backend-z5kq.onrender.com/docs

> **Note:** On free-tier hosting (Render), the backend service may spin down after inactivity and take ~30–50 seconds to wake up on the first request.

### Demo Accounts
Throwaway accounts for exploring the app. Please don't change passwords or delete data.

| Role    | Email                         | Password        |
|---------|-------------------------------|-----------------|
| Student | student_test@institution.edu  | StudentPass123! |
| Staff   | staff_cs_test@institution.edu | StaffPass123!   |

---

## Screenshots

### Login
![Login](docs/screenshots/login.png)

### AI Classification Preview
![AI Classification Preview](docs/screenshots/ai-classify.png)

### Student Dashboard
![Student Dashboard](docs/screenshots/student-dashboard.png)

### Grievance Resolution Timeline
![Grievance Timeline](docs/screenshots/timeline.png)

### Staff Dashboard
![Staff Dashboard](docs/screenshots/staff-dashboard.png)

<!-- TODO: add docs/screenshots/staff-rag.png (staff queue with an expanded AI RAG resolution draft) -->

---

## Overview

Educational institutions handle hundreds of student grievances each semester spanning hostel maintenance, laboratory hardware, electrical safety, library resources, and examination or fee issues. In traditional portals, students must manually guess which department and priority level to select, leading to misrouted tickets and delayed responses for urgent safety hazards.

Meanwhile, department staff often have to search through lengthy institutional handbooks and Standard Operating Procedures (SOPs) to determine fair, policy-compliant resolutions.

**ResolveRAG** solves both problems by combining Role-Based Access Control (RBAC), structured Large Language Model (LLM) classification, and Retrieval-Augmented Generation (RAG) over institutional policy documents. Students describe their issue in plain English; the backend routes it to the right department with an evidence-based priority, and staff can generate policy-grounded resolution drafts backed by vector similarity search in PostgreSQL (`pgvector`).

---

## Key Features

### Authentication & Role-Based Access Control (RBAC)
- Custom JWT authentication (`HS256`) with `bcrypt` password hashing (`passlib`).
- Public registration (`POST /auth/register`) restricted to `student` accounts; `staff` and `admin` accounts are created by admins.
- Database-backed `get_current_user` dependency and `require_role(...)` guards so permissions always reflect live PostgreSQL records.
- Role-scoped data access: students see only their own grievances; staff see only grievances assigned to their department; admins have full access.

### Grievance Management & Tracking
- Full CRUD for grievances, departments, categories, and users.
- Automatic `submitted_by` and `updated_by` attribution from the authenticated JWT user.
- Immutable audit timeline (`grievance_updates`) recording every status change and staff note in the same database transaction.

### AI-Powered Classification & Priority Detection
- `POST /ai/classify` analyzes plain-English complaints using Groq (`qwen/qwen3.8-27b`) with strict JSON output.
- Dynamically injects active PostgreSQL departments and categories into the prompt to prevent hallucinated IDs.
- Auto-triggers during `POST /grievances/` whenever `department_id`, `category_id`, or `priority` are omitted.

### Retrieval-Augmented Generation (RAG) Knowledge Base
- Admin policy ingestion (`POST /ai/policies`) chunks institutional SOPs, generates 384-dimensional embeddings locally via FastEmbed (`sentence-transformers/all-MiniLM-L6-v2`), and stores them in Supabase `pgvector` with an HNSW index.
- Staff/Admin resolution advisor (`POST /ai/suggest-resolution/{grievance_id}`) retrieves top-matching policy clauses via cosine distance (`<=>`) and drafts a cited resolution recommendation.

### React + Vite Frontend
- Split-screen `Login` and `Register` pages with optional `VITE_DEMO_MODE` quick-fill profile selector.
- Fixed collapsible `AppShell` sidebar with role-based navigation and global `401` / JWT expiration handling.
- **Student Portal:** Overview dashboard (`/student`), searchable/filterable list (`/student/grievances`), grievance detail timeline (`/student/grievances/:id`), and AI-assisted submission form (`/student/new`) with department/category overrides.
- **Staff Portal:** Department overview (`/staff`) and searchable/filterable queue (`/staff/queue`) with expandable RAG resolution drafts and status update controls.

---

## How It Works

```mermaid
flowchart LR
    A[Student / Staff\nReact + Vite] -->|JWT Bearer| B[FastAPI Backend]
    B -->|Auth & CRUD| C[(Supabase PostgreSQL)]
    B -->|Classify Complaint| D[Groq LLM\nqwen/qwen3.8-27b]
    B -->|Embed Query\nFastEmbed 384-d| E[pgvector HNSW\nCosine Search]
    E -->|Top-k Policy Chunks| D
    D -->|Structured JSON\nClassification / Draft| B
```

1. **Authentication:** A user signs in via `POST /auth/login`; FastAPI verifies the `bcrypt` hash and returns a signed JWT.
2. **Grievance Submission:** On `/student/new`, the student types a complaint and can preview AI classification (`POST /ai/classify`) or submit directly (`POST /grievances/`).
3. **AI Routing:** If department, category, or priority are omitted, the backend queries live DB departments/categories, calls Groq, and saves the classified grievance.
4. **RAG Resolution:** On `/staff/queue`, staff click **AI Suggest Resolution (RAG)** (`POST /ai/suggest-resolution/{id}`). The backend embeds the complaint, retrieves matching policy chunks from `pgvector`, and prompts Groq to draft a cited action plan. Staff review, edit, and post the update (`POST /grievance-updates/`).

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Backend** | Python, FastAPI, Uvicorn, Pydantic | REST API, validation, OpenAPI/Swagger docs |
| **Database** | PostgreSQL (Supabase), SQLAlchemy | Relational persistence and ORM |
| **Vector Store** | `pgvector` (HNSW index) | Cosine similarity search over policy chunks |
| **Auth & Security** | `python-jose` (HS256), `passlib`, `bcrypt` | JWT issuance/verification and password hashing |
| **LLM Inference** | Groq API (`qwen/qwen3.8-27b`) | Grievance classification and RAG resolution drafting |
| **Embeddings** | FastEmbed (`all-MiniLM-L6-v2`) | Local 384-dimensional text embeddings |
| **Frontend** | React 19, Vite, Tailwind CSS v4, Axios, React Router, Lucide | Role-based SPA UI and API integration |
| **Hosting** | Vercel (Frontend), Render (Backend), Supabase (DB) | Cloud deployment (see the Live Demo section above) |

---

## Project Structure

```text
Smart Grievance Management System/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI app entry point, CORS, router mounting
│   │   ├── database.py              # SQLAlchemy engine, SessionLocal, .env loader
│   │   ├── models.py                # ORM models (User, Department, Category, Grievance, Policy*)
│   │   ├── schemas.py               # Pydantic request/response schemas
│   │   ├── auth.py                  # bcrypt hashing and HS256 JWT helpers
│   │   ├── dependencies.py          # get_current_user and require_role RBAC guards
│   │   ├── routers/
│   │   │   ├── auth.py              # /auth/register and /auth/login
│   │   │   ├── users.py             # /users CRUD and /users/me
│   │   │   ├── departments.py       # /departments CRUD
│   │   │   ├── categories.py        # /categories CRUD
│   │   │   ├── grievances.py        # /grievances CRUD + AI auto-classification
│   │   │   ├── updateGrievance.py   # /grievance-updates timeline & atomic status updates
│   │   │   └── ai.py                # /ai/classify, /ai/policies, /ai/suggest-resolution/{id}
│   │   └── services/
│   │       ├── ai_classifier.py     # Groq structured-output grievance classifier
│   │       ├── embedding_service.py # FastEmbed 384-d embeddings and text chunking
│   │       └── rag_service.py       # Policy ingestion, pgvector search, RAG advisor
│   ├── test_full_flow.py            # End-to-end auth & protected route script
│   ├── test_rbac_flow.py            # Role-based access control verification script
│   ├── test_ai_classifier.py        # AI classification test script
│   ├── test_rag_pipeline.py         # Policy ingestion & pgvector retrieval script
│   └── test_resolution_recommendation.py # RAG resolution advisor test script
├── frontend/
│   ├── .env.example                 # Frontend environment variable template
│   ├── index.html                   # HTML shell with Inter & JetBrains Mono fonts
│   ├── package.json                 # Frontend dependencies and Vite scripts
│   ├── vite.config.js               # Vite + Tailwind CSS v4 plugin config
│   └── src/
│       ├── api.js                   # Axios client with JWT & 401/exp interceptors
│       ├── App.jsx                  # Router and role-protected routes
│       ├── index.css                # Theme tokens (--accent) and graph-paper grid
│       ├── components/
│       │   ├── layout/              # AppShell.jsx, ProtectedRoute.jsx
│       │   └── ui/                  # Button, Card, Badge, Input, Skeleton, EmptyState, Toast
│       └── pages/                   # Login, Register, StudentDashboard, MyGrievances, NewGrievance, GrievanceDetail, StaffDashboard, StaffQueue
├── .env.example                     # Backend environment variable template
├── LICENSE                          # MIT License
├── requirements.txt                 # Python dependencies
└── README.md
```

---

## Getting Started

### Prerequisites
- **Python** 3.11+ (tested on 3.13)
- **Node.js** 18+ and **npm**
- **Supabase PostgreSQL** database with the `vector` (`pgvector`) extension enabled
- **Groq API Key** (from [console.groq.com](https://console.groq.com/))

### 1. Clone the Repository
```powershell
git clone https://github.com/RdxPrasad/Smart-Grievance-Management-System.git
cd "Smart Grievance Management System"
```

### 2. Backend Setup (Windows PowerShell)
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
*(Linux/macOS: `python3 -m venv venv && source venv/bin/activate && pip install -r requirements.txt`)*

Copy `.env.example` to `.env` in the project root and fill in your values, then start the FastAPI server:
```powershell
Copy-Item .env.example .env
.\venv\Scripts\uvicorn app.main:app --app-dir backend --reload
```
The API will be available at `http://127.0.0.1:8000` and Swagger UI at `http://127.0.0.1:8000/docs`.

### 3. Frontend Setup
Copy `frontend/.env.example` to `frontend/.env`, then install dependencies and start Vite:
```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```
The frontend will be available at `http://localhost:5173`.

---

## Environment Variables

### Backend (`.env` in project root)
| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string (Supabase) | `postgresql://user:password@host:5432/postgres` |
| `JWT_SECRET_KEY` | Secret key for signing HS256 JWTs | `your-random-32-byte-secret` |
| `GROQ_API_KEY` | API key for Groq LLM inference | `gsk_your_groq_api_key` |

### Frontend (`frontend/.env`)
| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API base URL (defaults to `http://127.0.0.1:8000`) | `http://127.0.0.1:8000` |
| `VITE_DEMO_MODE` | Set to `true` to show demo profile buttons on Login | `true` |

---

## API Reference

### Authentication (`/auth`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/auth/register` | Public student registration |
| `POST` | `/auth/login` | Authenticate user and return JWT access token |

### Users (`/users`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/users/me` | Get current authenticated user profile |
| `GET` | `/users/` | List users (Admin only) |
| `POST` | `/users/` | Create staff/admin/student user (Admin only) |
| `GET` | `/users/{user_id}` | Get user by ID (Admin or self) |
| `PUT` | `/users/{user_id}` | Update user (Admin only) |
| `DELETE` | `/users/{user_id}` | Delete user (Admin only) |

### Grievances & Updates (`/grievances`, `/grievance-updates`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/grievances/` | List grievances scoped by role (student/staff/admin) |
| `POST` | `/grievances/` | Submit grievance (auto-classifies if fields omitted) |
| `GET` | `/grievances/{grievance_id}` | Get single grievance (role/ownership checked) |
| `PUT` | `/grievances/{grievance_id}` | Update grievance (Staff for dept / Admin) |
| `DELETE` | `/grievances/{grievance_id}` | Delete grievance (Admin only) |
| `GET` | `/grievance-updates/grievance/{grievance_id}` | Get timeline updates for a grievance |
| `POST` | `/grievance-updates/` | Update status and append timeline note |

### Departments & Categories (`/departments`, `/categories`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/departments/` | List all departments (Authenticated) |
| `POST` | `/departments/` | Create department (Admin only) |
| `GET` | `/categories/` | List all categories (Authenticated) |
| `POST` | `/categories/` | Create category (Admin only) |

### AI & RAG Engine (`/ai`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/ai/classify` | Classify complaint text into department, category, and priority |
| `POST` | `/ai/policies` | Upload and vectorize a policy document (Admin only) |
| `POST` | `/ai/suggest-resolution/{grievance_id}` | Generate RAG policy-grounded resolution draft (Staff / Admin) |

**Sample Request (`POST /ai/classify`):**
```json
{
  "complaint_text": "The projector in Room 302 sparked and has blown a bulb during class."
}
```

**Sample Response (`200 OK`):**
```json
{
  "department_id": 1,
  "department_name": "IT Support",
  "category_id": 10,
  "category_name": "Technology",
  "priority": "Urgent",
  "confidence_score": 0.95,
  "reasoning": "Sparking electrical equipment poses an immediate safety hazard.",
  "suggested_title": "Projector Sparking Safety Hazard"
}
```

---

## Database Design

```mermaid
erDiagram
    departments ||--o{ users : assigns
    departments ||--o{ grievances : routes_to
    departments ||--o{ policy_documents : scopes
    categories ||--o{ grievances : categorizes
    users ||--o{ grievances : submits
    users ||--o{ grievance_updates : posts
    users ||--o{ policy_documents : uploads
    grievances ||--o{ grievance_updates : tracks
    policy_documents ||--o{ policy_chunks : splits_into
```

- `users`: Stores user credentials (`hashed_password`), `role` (`student`, `staff`, `admin`), and `department_id`.
- `departments` & `categories`: Institutional routing targets.
- `grievances`: Stores complaints, priority (`Low`, `Medium`, `High`, `Urgent`), status (`Open`, `In Progress`, `Resolved`, `Rejected`), and foreign keys.
- `grievance_updates`: Immutable timeline entries linked to `grievances` and `users`.
- `policy_documents` & `policy_chunks`: Knowledge base metadata and 384-d `VECTOR(384)` embeddings indexed with HNSW.

---

## Deployment

- **Frontend:** Deployed on **Vercel**, configured with `VITE_API_BASE_URL` pointing to the backend (see the Live Demo section above).
- **Backend:** Deployed on **Render** running FastAPI with Uvicorn and production environment variables (`DATABASE_URL`, `JWT_SECRET_KEY`, `GROQ_API_KEY`).
- **Database:** Managed PostgreSQL on **Supabase** with `pgvector` enabled.

---

## Testing

The repository includes standalone Python verification scripts in `backend/`:
- `backend/test_full_flow.py` — Health check, student registration, login, and protected route access.
- `backend/test_rbac_flow.py` — Role restrictions for Student, Staff, and Admin across departments, grievances, and timeline updates.
- `backend/test_ai_classifier.py` — Groq classification accuracy across sample scenarios.
- `backend/test_rag_pipeline.py` & `backend/test_resolution_recommendation.py` — Policy ingestion, `pgvector` cosine search, and RAG resolution generation.

Run any script from the project root with the virtual environment active:
```powershell
.\venv\Scripts\python.exe backend\test_rbac_flow.py
```

---

## Engineering Decisions & Learnings

1. **Database as Source of Truth for RBAC:** Rather than trusting role claims inside a potentially stale JWT payload, `get_current_user` re-queries PostgreSQL on every request so role or department changes take effect immediately.
2. **Dynamic Prompt Grounding:** Injecting live `departments` and `categories` from PostgreSQL into the Groq prompt prevents the LLM from inventing non-existent department IDs.
3. **Local Embeddings + `pgvector`:** Using `fastembed` (`all-MiniLM-L6-v2`) locally with Supabase `pgvector` avoids external embedding API costs and keeps vector search inside the same PostgreSQL database.
4. **Resilient Auth Interceptor:** The Axios client checks JWT `exp` before sending requests and dedupes `401` redirects while preserving `returnTo` paths.

---

## Roadmap

- [ ] **Admin Dashboard UI:** Build frontend views for Users & Roles, Departments & Categories, and Policy Library management.
- [ ] **PDF / DOCX Policy Upload:** Add server-side text extraction for uploaded policy documents.
- [ ] **Duplicate Grievance Detection:** Use `pgvector` similarity to surface related open grievances before submission.
- [ ] **Analytics & SLA Tracking:** Add resolution-time metrics, department charts, and automated SLA escalation.
- [ ] **Notifications:** In-app and email alerts for status updates.

---

## Author

**Prasad Sanjay Aware**
- GitHub: https://github.com/RdxPrasad
- LinkedIn: https://www.linkedin.com/in/prasadaware

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file.
