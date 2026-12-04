# SchemaMorph AI

> Monolith-to-microservices database decomposition platform.
> Analyzes monolithic PostgreSQL schemas to extract modular microservice boundaries using graph clustering and Google Gemini.

## Overview

Splitting a monolithic database into separate microservices is hard to get right manually, and relying purely on an LLM gives different table groupings every time you run it.

SchemaMorph AI separates the math from the naming:

1. **Graph Partitioning**: Extracts table schemas and query logs via `sqlglot`, builds a weighted dependency graph in `NetworkX`, and partitions tables using **Louvain Community Detection** based on foreign keys and query co-access frequencies.
2. **AI Narration**: Google Gemini inspects the clusters to assign domain service names, write architectural rationale, and suggest fixes for cross-service queries.
3. **Validation**: Rule-based checks verify partition completeness, flag circular dependencies, catch orphaned tables, and list broken foreign-key constraints before exporting DDL.

---

## Technical Foundations

Most AI-assisted database refactoring tools struggle with repeatability. SchemaMorph AI separates structural decomposition from semantic explanation:

- **Graph Partitioning First, LLM Second**: Service boundaries are computed deterministically through graph modularity optimization. The LLM is strictly used downstream to document domain context and explain trade-offs.
- **Deterministic and Reproducible**: Because clustering relies on graph mathematics with a fixed random seed (`random_state=42`), the same input schema consistently produces identical partition boundaries.
- **Workload-Aware Optimization**: Beyond static foreign-key constraints, the parser analyzes transaction logs (`SELECT` and `JOIN` statements). Highly co-accessed tables are grouped together to minimize distributed transactions and network latency.
- **Integrity Constraints**: The validation engine enforces structural rules, identifying foreign-key crossings and cyclical service dependencies prior to DDL export.

---

## Key Features

- **Deterministic Graph Clustering**: Foreign-key dependencies (weighted 2.0) and query co-access patterns (weighted 1.0) are modeled as a weighted graph and partitioned using Louvain modularity optimization.
- **AI-Assisted Domain Narration**: Gemini AI provides architectural rationale for each cluster, suggests microservice naming, and identifies queries requiring API composition.
- **Rule-Based Integrity Validation**: Automated validation checks for orphan tables, cross-service dependencies, and cyclic relations with remediation notes.
- **Per-Service DDL Generation**: Generates clean, isolated SQL schemas for each identified service with external foreign keys decoupled.
- **Dual Interactive Visualizations**: Side-by-side **Monolith Graph View** and **Microservice Graph View** powered by `@xyflow/react` and `@dagrejs/dagre` auto-layout for structural inspection.
- **Modern Web Interface**: Built with React 18, Vite, Tailwind CSS, Framer Motion, and Three.js canvas backgrounds.
- **Authentication & Access Control**: JWT token authentication with bcrypt password hashing, password complexity checks, email domain filtering, custom canvas-based CAPTCHA verification, Google OAuth sign-in, protected sessions, and optional **TOTP two-factor authentication (2FA)** with backup codes.
- **Persistent Project Management**: Project history tracking with session caching, metric overviews, and project deletion support.
- **Exportable Documentation**: Markdown reports with structural metrics, service breakdowns, and query diff analysis.

---

## System Architecture

```mermaid
flowchart TD
    A[Monolithic PostgreSQL DDL / SQL Queries] --> B[1. SQL Parsing with sqlglot]
    B --> C[2. Weighted Dependency Graph NetworkX]
    C --> D[3. Louvain Community Detection]
    D --> E[4. Gemini AI Semantic Narration]
    E --> F[5. Rule-Based Integrity Validation]
    F --> G[6. Per-Service DDL & Report Generation]
    G --> H[7. Interactive React Flow Dashboard & Markdown Export]
```

### Pipeline Stages

1. **DDL Parsing**: Extracts table schemas, column types, primary keys, and foreign keys using `sqlglot` (PostgreSQL dialect).
2. **Workload Analysis**: Parses query logs to identify table co-access frequencies in transactions, categorizing operations by read/write patterns.
3. **Graph Construction**: Constructs an undirected graph in `NetworkX` where nodes represent tables and edge weights reflect relational and query coupling.
4. **Community Detection**: Executes Louvain modularity optimization to find optimal natural service boundaries without requiring a predefined cluster count.
5. **Semantic Narration**: Gemini assigns domain names (e.g., `Order Service`, `User Service`) and generates technical justifications, with an automatic rule-based fallback if the API is unreachable.
6. **Integrity Validation**: Evaluates service boundaries against dependency rules, flagging cross-boundary queries and cyclic service references.
7. **Export & UI**: Generates per-service DDL files, downloadable Markdown reports, and interactive React Flow visualization graphs.

---

## Tech Stack

### Backend
- **Framework**: FastAPI (Python 3.11+) + Uvicorn
- **SQL Parsing**: `sqlglot` (PostgreSQL dialect parser)
- **Graph & Algorithms**: `networkx`, `python-louvain`
- **AI / LLM**: Google Gemini via Google GenAI SDK (with deterministic fallback)
- **Database**: Supabase PostgreSQL (production) / SQLite (local dev) — SQLAlchemy 2.0 ORM with connection pooling support
- **Authentication**: `python-jose` (JWT / HS256), `passlib` (bcrypt), `pyotp` (TOTP 2FA), `google-auth`
- **Validation**: Pydantic v2
- **Testing**: `pytest`, `pytest-asyncio`, `pytest-cov`

### Frontend
- **Framework**: React 18 + Vite 8
- **Styling**: Tailwind CSS 3.4
- **Animations**: Framer Motion
- **Graph Visualization**: `@xyflow/react` (React Flow) + `@dagrejs/dagre` auto-layout
- **3D Graphics**: `Three.js`, `@react-three/fiber`, `@react-three/drei`
- **State Management**: Zustand (auth + analysis stores)
- **UI & Auth**: `react-hot-toast`, `@react-oauth/google`, `qrcode`
- **Routing & HTTP**: `react-router-dom` v7, `axios` with JWT interceptor

### Infrastructure
- **CI/CD**: GitHub Actions (`.github/workflows/ci.yml`)
- **Hosting**: Vercel (frontend), Render (backend), Supabase PostgreSQL (transaction pooler)
- **Containerization**: Docker & Docker Compose
- **Configuration**: Environment-based CORS and application settings

---

## Project Structure

```
SchemaMorph-AI/
├── .github/workflows/
│   └── ci.yml                     # Lint, test, and Docker build checks
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── ai/                    # Gemini AI engine and prompt templates
│   │   │   ├── engine.py          #   LLM invocation with fallback logic
│   │   │   └── prompts.py         #   Structured prompt templates
│   │   ├── api/                   # FastAPI routers & dependencies
│   │   │   ├── dependencies.py    #   Database session lifecycle
│   │   │   └── v1/
│   │   │       ├── analysis.py    #   Pipeline execution & project sessions
│   │   │       ├── auth.py        #   Auth & TOTP 2FA endpoints
│   │   │       ├── google_auth.py #   Google OAuth login & verification
│   │   │       ├── queries.py     #   Query log ingestion
│   │   │       ├── router.py      #   API v1 root router
│   │   │       └── schema.py      #   DDL file upload & processing
│   │   ├── core/                  # Security utilities
│   │   │   └── security.py        #   Password hashing, token generation, complexity checks
│   │   ├── graph/                 # Graph construction & partitioning
│   │   │   ├── builder.py         #   Weighted dependency graph construction
│   │   │   └── clusterer.py       #   Louvain modularity clustering
│   │   ├── models/                # Database models & Pydantic schemas
│   │   │   ├── database.py        #   SQLAlchemy ORM models
│   │   │   └── schemas.py         #   Pydantic request & response schemas
│   │   ├── parsers/               # SQL parsing engine
│   │   │   ├── query_parser.py    #   Query co-access analyzer
│   │   │   └── schema_parser.py   #   DDL schema parser
│   │   ├── reports/               # Output generation
│   │   │   └── generator.py       #   Per-service DDL & report synthesis
│   │   ├── validation/            # Structural integrity verification
│   │   │   └── validator.py       #   Boundary & dependency validation
│   │   └── main.py                # FastAPI entry point
│   ├── tests/                     # Automated test suites (91 tests)
│   │   ├── fixtures/              # Sample schemas and SQL test files
│   │   ├── integration/           # API and end-to-end integration tests
│   │   └── unit/                  # Parser, graph builder, AI engine, and security unit tests
│   ├── Dockerfile
│   ├── requirements.txt           # Python dependencies
│   └── run.py                     # Local development runner
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js          # Axios client with JWT interceptor
│   │   ├── components/
│   │   │   ├── AppLayout.jsx      # Protected layout wrapper
│   │   │   ├── Background3D.jsx   # Three.js background canvas
│   │   │   ├── Captcha.jsx        # Custom canvas CAPTCHA component
│   │   │   ├── FloatingNav.jsx    # Floating header navigation
│   │   │   ├── HolographicOverlay.jsx # 3D background holographic layer
│   │   │   ├── MicroserviceGraphView.jsx # Clustered service graph view
│   │   │   ├── MonolithGraphView.jsx    # Pre-split monolithic graph view
│   │   │   ├── Navbar.jsx         # Main navigation bar
│   │   │   ├── QueryDiff.jsx      # Cross-service query viewer
│   │   │   ├── ServicePanel.jsx   # Service details sidebar
│   │   │   ├── ValidationBadge.jsx # Validation status badge
│   │   │   └── WebGLLoader.jsx    # Initial WebGL loading transition
│   │   ├── data/
│   │   │   └── sampleSchemas.js   # Preloaded sample schemas
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx      # Partition visualization & metrics
│   │   │   ├── GoogleCallback.jsx # Google OAuth callback handler
│   │   │   ├── History.jsx        # Analysis run history
│   │   │   ├── Landing.jsx        # Product landing page
│   │   │   ├── Login.jsx          # Login view
│   │   │   ├── ProfileSettings.jsx# User settings
│   │   │   ├── Register.jsx       # User registration
│   │   │   ├── Team.jsx           # Project contributors
│   │   │   ├── TwoFactorSetup.jsx # 2FA QR setup & backup codes
│   │   │   ├── TwoFactorVerify.jsx# 2FA login verification
│   │   │   └── Upload.jsx         # Schema & query ingestion page
│   │   ├── store/
│   │   │   ├── authStore.js       # Zustand auth store
│   │   │   └── useAnalysisStore.js# Zustand session state
│   │   ├── App.jsx                # Application router
│   │   ├── index.css              # Global styles & theme definitions
│   │   └── main.jsx               # React entry point
│   ├── Dockerfile
│   ├── jsconfig.json              # Path aliases
│   ├── nginx.conf
│   ├── package.json               # Frontend dependencies
│   ├── tailwind.config.js         # Tailwind configuration
│   ├── vercel.json                # Vercel SPA & API rewrites
│   └── vite.config.js             # Vite configuration
│
├── docker-compose.yml             # Local multi-service orchestration
├── .env                           # Environment variables
├── .gitignore
└── README.md
```

---

## Getting Started

### Prerequisites
- **Python**: 3.11+
- **Node.js**: 18+ (with `npm`)
- **Gemini API Key**: Available from [Google AI Studio](https://aistudio.google.com)

---

### 1. Backend Setup

```bash
cd backend

# Create and activate virtual environment
# Windows:
python -m venv venv
.\venv\Scripts\activate

# macOS / Linux:
python3 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

Create a `.env` file in the project root:

```env
# Database connection (PostgreSQL or local SQLite for testing)
DATABASE_URL=postgresql://user:password@host:port/dbname

# Google Gemini API
GEMINI_API_KEY=your-google-ai-api-key

# JWT Signing Key
SECRET_KEY=your-random-secret-key-minimum-32-bytes

# CORS & Frontend URL
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FRONTEND_URL=http://localhost:5173

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/api/v1/auth/google/callback
```

Start the FastAPI application:
```bash
python run.py
```
- API server: `http://localhost:8000`
- Interactive OpenAPI documentation: `http://localhost:8000/docs`
- ReDoc documentation: `http://localhost:8000/redoc`

---

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```
- Web application: `http://localhost:5173`

---

### 3. Docker Deployment (Optional)

```bash
# Build and run containers
docker-compose up --build
```
- Backend: `http://localhost:8000`
- Frontend: `http://localhost:80`

---

## API Reference

All application endpoints are versioned under `/api/v1`. Protected routes require a Bearer token in the `Authorization` header.

| Method | Endpoint | Auth Required | Description |
|---|---|:---:|---|
| `POST` | `/api/v1/auth/register` | No | Register new user account with domain and complexity checks |
| `POST` | `/api/v1/auth/login` | No | Authenticate user and issue JWT token (24-hour expiration) |
| `POST` | `/api/v1/auth/2fa/verify` | No (temp token) | Verify TOTP/backup code to complete 2FA login |
| `GET`  | `/api/v1/auth/2fa/status` | Yes | Check whether 2FA is enabled for the current user |
| `POST` | `/api/v1/auth/2fa/setup` | Yes | Generate a TOTP secret and provisioning URI (QR code) |
| `POST` | `/api/v1/auth/2fa/enable` | Yes | Enable 2FA after verifying a TOTP code; returns backup codes |
| `POST` | `/api/v1/auth/2fa/disable` | Yes | Disable 2FA after confirming the user's password |
| `GET`  | `/api/v1/auth/google/login` | No | Return Google OAuth authorization URL |
| `GET`  | `/api/v1/auth/google/callback` | No | Handle Google OAuth redirect callback |
| `POST` | `/api/v1/auth/google/verify` | No | Verify Google ID token from frontend sign-in button |
| `GET`  | `/api/v1/auth/me` | No | Health check for authentication subsystem |
| `POST` | `/api/v1/upload-schema` | Yes | Upload monolithic SQL DDL (file or raw text) |
| `POST` | `/api/v1/upload-queries` | Yes | Attach query logs to an active analysis session |
| `POST` | `/api/v1/analyze` | Yes | Run the complete 7-step decomposition pipeline |
| `GET`  | `/api/v1/session/{id}` | Yes | Fetch cached analysis results and graph models |
| `GET`  | `/api/v1/projects` | Yes | List all projects belonging to authenticated user |
| `DELETE` | `/api/v1/projects/{id}` | Yes | Delete a saved project and associated records |
| `GET`  | `/health` | No | Service health check |

---

## Security Controls

| Control | Description |
|---|---|
| **Password Hashing** | Uses `bcrypt` through `passlib` with configurable rounds. |
| **Password Complexity** | Enforces minimum 8 characters with lowercase, uppercase, digit, and symbol constraints. |
| **Domain Allowlisting** | Restricts registrations to recognized educational and institutional domains (`gmail.com`, `gla.ac.in`, etc.). |
| **CAPTCHA Verification** | Canvas-rendered visual distortion with noise lines to deter automated submissions. |
| **Token Authentication** | Signed HS256 JWT tokens with 24-hour lifespan. |
| **Two-Factor Authentication** | Optional TOTP-based 2FA (Google Authenticator, Authy, etc.) with one-time backup codes. Login requires password + 6-digit code when 2FA is enabled. |
| **CORS Policy** | Whitelist-based origin filtering via environment configuration. |
| **Payload Validation** | Strict schema validation on all incoming request bodies using Pydantic v2. |

---

## Two-Factor Authentication (2FA)

SchemaMorph AI supports optional **time-based one-time password (TOTP)** two-factor authentication. When enabled, users must enter a 6-digit code from their authenticator app (Google Authenticator, Authy, etc.) in addition to their password at login.

### How it works

1. **Setup**: In **Profile Settings → Two-Factor Authentication**, click "Set up Two-Factor Authentication". A secret key and QR code are generated.
2. **Scan**: Scan the QR code with your authenticator app, or manually enter the setup key.
3. **Verify**: Enter the 6-digit code from your app to confirm it works.
4. **Backup codes**: Eight one-time backup codes are shown **once**. Save them somewhere safe — they let you sign in if you lose access to your authenticator app, and they cannot be retrieved again.
5. **Login**: After entering your email and password, you'll be prompted for your 2FA code before receiving your access token.

### API flow

1. `POST /api/v1/auth/login` → returns `requires_2fa: true` and a short-lived `temp_token` when 2FA is enabled.
2. `POST /api/v1/auth/2fa/verify` → submit the `temp_token` and 6-digit code to receive the full access token.
3. `GET /api/v1/auth/2fa/status`, `POST /api/v1/auth/2fa/setup`, `POST /api/v1/auth/2fa/enable`, `POST /api/v1/auth/2fa/disable` → manage 2FA (authenticated).

### Disabling 2FA

2FA can be disabled from **Profile Settings → Two-Factor Authentication** by re-entering your account password, or via `POST /api/v1/auth/2fa/disable`.

---

## Testing

Unit and integration tests cover the schema/query parsers, graph clustering, AI fallback, security rules, and API pipeline.

### Backend Test Suite (91 Tests)

```bash
cd backend
pytest tests/ -v
```

| Test Suite | File / Scope | Tests |
|---|---|:---:|
| **API Pipeline Integration** | `tests/integration/test_api_pipeline.py` | 14 |
| **Password Policy & Auth** | `tests/integration/test_auth_password.py` | 1 |
| **Query Parser** | `tests/test_query_parser.py` | 10 |
| **AI Engine & Fallback** | `tests/unit/test_ai_engine.py` | 9 |
| **Graph Builder & Louvain** | `tests/unit/test_graph_builder.py` | 20 |
| **Schema Parser (FK & Edge Cases)** | `tests/unit/test_schema_parser.py` | 29 |
| **Password & Security Rules** | `tests/unit/test_security.py` | 8 |
| **Total Passed** | | **91** |

### Frontend Build Verification

```bash
cd frontend
npm run build
```

---

## Application Routes

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Landing page with 3D visualization |
| `/login` | Public | User authentication |
| `/register` | Public | Account creation with CAPTCHA validation |
| `/auth/google/callback` | Public | Google OAuth redirect callback |
| `/2fa-verify` | Public (temp token) | Two-factor authentication verification step during login |
| `/upload` | Protected | DDL and workload query ingestion |
| `/2fa-setup` | Protected | Enable / manage two-factor authentication |
| `/dashboard/:sessionId` | Protected | Interactive graph viewer, partition breakdown, and report download |
| `/history` | Protected | Previous analysis run management |
| `/profile` | Protected | Account profile settings |
| `/team` | Protected | Project contributor details |

---

## Team & Contributors

- **Raghuraj Pratap Rajpoot** — *Lead & Architect* (Graph analysis engine, AI pipeline, backend architecture)
- **Samridhi Singh** — *Frontend Engineer* (React Flow visualization, UI design, Zustand state management)
- **Samridhi Jaiswal** — *Backend Engineer* (SQL parsing, database schema, validation pipeline)

---

## License

This project is licensed under the MIT License.
