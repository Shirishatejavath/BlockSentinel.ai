# BlockSentinel.ai

> **Secure every crypto transaction with real-time on-chain intelligence.**

BlockSentinel.ai is a transaction security and wallet risk-scoring platform for the **Algorand** blockchain. Powered by the **TXS Engine**, it inspects on-chain behavior via the Algorand Indexer, evaluates risk heuristics in real time, simulates transaction safety before signing, and records verified high-risk signals in an immutable **PyTeal** on-chain registry.

> **[Detailed Architecture & System Flow →](docs/architecture.md)**  
> **[Lora (App Lab) — Deploy, ABI Calls & Box Refs →](docs/app-lab.md)**  
> **[Smart Contracts Guide →](contracts/README.md)**

---

## 🏗 Architecture Overview

```mermaid
graph LR
    User((User)) -->|Wallet Address| FE["Frontend (React + Vite)"]
    FE -->|POST /analyze-wallet| BE["Backend (FastAPI + TXS Engine)"]
    BE -->|Query TX History| IDX["Algorand TestNet Indexer"]
    IDX -->|Transactions / Fallback| BE
    BE -->|Read / Write High Risk| RR["RiskRegistry Smart Contract (PyTeal)"]
    RR -->|Box Storage| ALGO[("Algorand TestNet")]
    BE -->|Score, Reasons & On-Chain State| FE
```

---

## 🚀 Core Features

### ⚡ TXS Engine (`backend/services/txs_engine/`)
- Queries live wallet transaction history from the Algorand TestNet Indexer (`https://testnet-idx.algonode.cloud`).
- Scores wallets (`0–100`, classified as `LOW`, `MEDIUM`, or `HIGH`) across six dimensions:
  - **Activity**: Total transaction volume
  - **Frequency**: Average transactions per day
  - **Recency**: Wallet age in days
  - **Interaction**: Unique counterparty diversity
  - **Large TX**: High-value payment detection (`> 1000 ALGO`)
  - **Patterns**: Rapid repeat bursts and circular/clustered fund flows
- Automatically falls back to deterministic/simulated data (`is_real_data: false`) if the Indexer API is unreachable or rate-limited.

### 🧪 Transaction Simulator (`backend/services/simulate.py`)
- Evaluates a proposed transfer (`from_wallet`, `to_wallet`, `amount`, `asset`) before execution.
- Combines transfer checks (large amount, new/empty receiver, flagged receiver) with the receiver's TXS analysis into a blended risk score, warnings list, and recommendation.

### 🔗 On-Chain Risk Registry (`contracts/risk_registry.py`)
- ARC-4 ABI smart contract (**`RiskRegistry`**) compiled with PyTeal (TEAL v8).
- Stores `(score: uint64, updated_at: uint64)` in Algorand **box storage** keyed by each wallet's 32-byte public key.
- Exposes `set_risk(address_pk, score)` (creator-only), `delete_risk(address_pk)` (creator-only), and `get_risk(address_pk) -> (exists, score, updated_at)`.
- When configured via environment variables, `POST /analyze-wallet` reads the on-chain registry entry and best-effort writes `HIGH`-risk wallets on-chain.

### 📱 Wallet Risk Dashboard (`frontend/`)
- React + TypeScript + Tailwind CSS v4 interface to analyze any Algorand address, inspect risk score, severity badge, data provenance (`indexer data` vs `fallback / mock`), risk reasons, and raw on-chain registry state.

---

## 🛠 Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Axios |
| **Backend** | Python (3.11+), FastAPI, Uvicorn, Pydantic |
| **Blockchain** | PyTeal, `py-algorand-sdk`, `algokit-utils`, Algorand TestNet (AlgoNode) |
| **Deployment** | Vercel (`frontend/vercel.json`), Render (`backend/render.yaml`) |

---

## 📁 Repository Structure

```text
BlockSentinel.ai/
├── backend/
│   ├── main.py                      # FastAPI app & HTTP endpoints
│   ├── requirements.txt             # Python dependencies
│   ├── render.yaml                  # Render deployment configuration
│   ├── .env.example                 # Backend environment template
│   └── services/
│       ├── risk_registry.py         # Algod client & RiskRegistry box read/write
│       ├── simulate.py              # Pre-transaction risk simulation
│       └── txs_engine/
│           ├── analyzer.py          # Indexer fetcher, parser & TXSEngine
│           ├── scoring.py           # Multi-factor 0–100 risk scoring
│           ├── patterns.py          # Rapid repeat & circular flow heuristics
│           └── explanation.py       # Human-readable risk reason generator
├── contracts/
│   ├── risk_registry.py             # PyTeal ARC-4 RiskRegistry router
│   ├── build.py                     # Compiles TEAL, ARC-32 & ARC-56 specs
│   ├── deploy.py                    # Deploys RiskRegistry to Algorand TestNet
│   ├── interact_abi.py              # CLI helper for set_risk / get_risk ABI calls
│   ├── .env.example                 # Contract deployment env template
│   ├── README.md                    # Contract build & deployment instructions
│   └── artifacts/                   # Compiled approval.teal, clear.teal, ARC-32 & ARC-56 JSON
├── frontend/
│   ├── src/
│   │   ├── App.tsx                  # Wallet risk analysis dashboard
│   │   ├── main.tsx                 # React entry point
│   │   └── index.css                # Tailwind CSS v4 entry
│   ├── package.json                 # Frontend dependencies & scripts
│   ├── vercel.json                  # Vercel build & SPA rewrite config
│   └── .env.example                 # Frontend environment template
├── docs/
│   ├── architecture.md              # Architecture & heuristics deep dive
│   └── app-lab.md                   # Lora (App Lab) TestNet walkthrough
├── .gitignore
└── README.md
```

---

## 🏁 Getting Started

### Prerequisites
- **Python 3.11+**
- **Node.js 18+** and **npm**

### 1. Configure Environment Variables

Copy the example environment files (never commit `.env` files):

```bash
# Backend (used by FastAPI and contract scripts)
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

In `backend/.env`:
- `ALGOD_ADDRESS` — Algod endpoint (default: `https://testnet-api.algonode.cloud`)
- `ALGOD_TOKEN` — Leave blank for AlgoNode
- `RISK_REGISTRY_APP_ID` — Deployed `RiskRegistry` application ID (optional; required for on-chain registry reads/writes)
- `CREATOR_MNEMONIC` — Funded creator account mnemonic (optional; required only for on-chain `set_risk` writes and contract deployment)

In `frontend/.env`:
- `VITE_API_URL` — Backend URL (e.g., `http://localhost:8000` for local development)

### 2. Run the Backend (TXS Engine)

```bash
cd backend
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# macOS / Linux:
# source venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Interactive API docs will be available at `http://localhost:8000/docs`.

### 3. Run the Frontend (Dashboard)

```bash
cd frontend
npm install
npm run dev
```

Useful frontend checks:
```bash
npm run lint     # ESLint check
npm run build    # TypeScript check (tsc -b) + Vite production build
```

### 4. Smart Contracts & Artifacts (Optional)

From the repository root:

```bash
# Rebuild TEAL + ARC-32 / ARC-56 artifacts under contracts/artifacts/
python contracts/build.py

# Deploy a new RiskRegistry instance to TestNet (requires funded CREATOR_MNEMONIC)
python contracts/deploy.py

# Test ABI calls (auto-funds app escrow if needed, then calls set_risk & get_risk)
python contracts/interact_abi.py --address YOUR_58_CHAR_ALGORAND_ADDRESS --score 85
```

See [contracts/README.md](contracts/README.md) and [docs/app-lab.md](docs/app-lab.md) for Lora (App Lab) setup and box reference details.

---

## 📡 API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | Health check returning engine version and blockchain (`TXS v2.0.0`, `Algorand`) |
| `POST` | `/analyze-wallet` | Analyzes `{"wallet_address": "..."}` and returns `score`, `risk`, `reasons`, `breakdown`, `tx_count`, `is_real_data`, and `on_chain` |
| `POST` | `/simulate-transaction` | Simulates `{"from_wallet", "to_wallet", "amount", "asset"}` and returns `risk_score`, `risk_level`, `warnings`, `recommendation`, and `receiver_analysis` |
| `GET` | `/transactions/{wallet}` | Returns sample transaction records for the specified wallet |
| `GET` | `/alerts` | Returns up to the 5 most recent `HIGH`-risk analyses from in-memory session history |

---

## ☁️ Deployment

- **Backend (Render)**: Configured via `backend/render.yaml` (`uvicorn main:app --host 0.0.0.0 --port 10000`, health check `/`). Set `ALGOD_ADDRESS`, `ALGOD_TOKEN`, `RISK_REGISTRY_APP_ID`, and `CREATOR_MNEMONIC` in Render environment variables if enabling on-chain writes.
- **Frontend (Vercel)**: Configured via `frontend/vercel.json`. Set `VITE_API_URL` in Vercel project settings to your deployed backend URL.

---

## 🔐 Security Practices

- `.env` and secret files are excluded via `.gitignore`.
- Never commit `CREATOR_MNEMONIC` or private keys to version control.
- Rotate keys/mnemonics immediately if accidentally exposed.

---

*Built for Algorand Hack Series 3.*
