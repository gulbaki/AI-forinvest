# Multi-Agent Financial Intelligence System

A multi-agent financial analysis API: real-time market data (Yahoo Finance MCP), retrieval over company filings (RAG on Chroma), news search (Tavily MCP), and deterministic portfolio optimization — orchestrated with LangGraph and synthesized by Gemini into a single cited answer.

![Langflow visual workflow](docs/images/langflow-workflow.png)

> Decision-support only. Not investment advice.

## Architecture

```mermaid
flowchart LR
    UI["Web UI / REST"] --> API["NestJS API"]
    API --> SUP["Supervisor\nGemini structured routing"]
    SUP -->|conditional edges| MARKET["Market Agent\nYahoo Finance MCP"]
    SUP -->|conditional edges| RAG["RAG Agent\nGemini embeddings + Chroma"]
    SUP -->|conditional edges| NEWS["News Agent\nTavily MCP"]
    MARKET --> JOIN(("join"))
    RAG --> JOIN
    NEWS --> JOIN
    JOIN --> PORT["Portfolio Agent\nDeterministic optimizer"]
    PORT --> SYN["Synthesis Agent\nGemini"]
    SYN --> OUT["Cited JSON answer"]
```

- **LLM routing, deterministic harness.** A Gemini structured-output supervisor picks only the agents a query needs (Zod-validated); selected agents run in parallel via LangGraph conditional edges. Router failure degrades to running every specialist; a "no analysis applies" decision returns a guidance message instead of fabricated analysis.
- **Numbers are computed, never generated.** Portfolio optimization is plain TypeScript (grid search + constraint checks). Infeasible constraints — like the sample portfolio's 2% dividend floor, which no AAPL/MSFT/GOOGL allocation can satisfy — return the exact violations and the nearest achievable allocation.
- **Every claim is cited.** Answers reference market observations, document pages, or news URLs; one failed agent yields a `partial` answer with warnings, never a silent gap.
- **LangChain components end to end:** `PDFLoader`/`DocxLoader`, `RecursiveCharacterTextSplitter`, the community Chroma vector store, and `@langchain/mcp-adapters` for MCP session management.

## Running it

Requirements: Docker + free API keys for [Gemini](https://aistudio.google.com/apikey) and [Tavily](https://app.tavily.com).

```bash
# 1. Configure secrets (variable names documented in .env.example)
cp .env.example .env   # fill GEMINI_API_KEY and TAVILY_API_KEY

# 2. Start the API (:3000) and Chroma (:8000)
docker compose up --build

# 3. Ingest the documents (one-time, in a second terminal)
docker compose exec app node dist/cli/ingest.js --path data/documents
```

Then open **http://localhost:3000** — a minimal web UI with the five challenge queries as one-click chips. Swagger lives at `/api-docs`, health at `/health`. Or via curl:

```bash
curl -s -X POST http://localhost:3000/api/v1/analyze \
  -H 'Content-Type: application/json' \
  -d '{"query":"What are MSFT'\''s risk factors?"}'
```

The first market query is slow (~30-60s) while `uvx` bootstraps the Yahoo MCP server; later calls are fast.

Optional Langflow visual companion (documents the LangGraph flow, non-executable — LangGraph remains the only runtime orchestrator):

```bash
docker compose --profile visual up -d   # http://localhost:7860
```

Local development (Node 22+, `uv` on PATH):

```bash
npm install
docker compose up -d chroma
npm run ingest -- --path data/documents
npm run start:dev
```

Quality gates: `npm test` (unit, graph, e2e, and a five-query RAG retrieval eval — all offline via fakes), `npm run lint`, `npm run typecheck`, `npm run build`.

## What we would add next

- **Retrieval quality at scale** — cross-encoder reranking and query expansion (skipped deliberately: with a four-document corpus, metadata filtering + top-k is the right size).
- **Company/year retrieval filters** — chunk metadata already stores `company`, `year`, and `documentType`; wiring them into query-time filters and richer citations is prepared but unfinished.
- **Bounded per-call MCP retries** — the `@langchain/mcp-adapters` migration traded the hand-rolled transient-retry layer for less code; failed calls currently surface immediately as `partial` answers.
- **Document upload API** — ingestion is a CLI today; a `POST /documents` endpoint would make the corpus dynamic.
- **LangSmith evaluation datasets** — traces are wired; curated eval sets with faithfulness/relevancy scoring (as in production systems like [Bayer's PRINCE](https://martinfowler.com/articles/reliable-llm-bayer.html), the architectural reference for this design) would come next.
- **Multi-provider LLM fallback** — the model is env-configurable, but a second provider would remove the single-vendor availability risk.
