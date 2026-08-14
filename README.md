# Multi-Agent Financial Intelligence System

A small, explainable, production-minded financial research API built for the 24-hour TypeScript/Node.js challenge. It combines live market data, document RAG, current news, deterministic portfolio optimization, and a controlled LangGraph workflow.

This project is a research assistant, not investment advice.

## What is implemented

- NestJS API with DTO validation, Swagger, structured errors, and health checks.
- Gemini structured generation and Gemini embeddings.
- Yahoo Finance MCP for historical prices and stock information.
- Tavily MCP for current portfolio news.
- PDF, Markdown, and text ingestion with page-aware citations.
- Chroma vector storage and retrieval.
- LangGraph orchestration across Supervisor, Market, RAG, News, Portfolio, and Synthesis agents.
- Deterministic 5% portfolio allocation search.
- Partial responses when a specialist fails but other citable evidence remains.
- LangSmith-compatible LangChain/LangGraph tracing.
- Jest unit, e2e, and five-query RAG evaluation tests.
- Docker Compose and a Langflow visual companion.

## Architecture

```mermaid
flowchart LR
    API["NestJS API"] --> SUP["Supervisor"]
    SUP --> MARKET["Market Agent\nYahoo Finance MCP"]
    MARKET --> RAG["RAG Agent\nGemini + Chroma"]
    RAG --> NEWS["News Agent\nTavily MCP"]
    NEWS --> PORT["Portfolio Agent\nDeterministic optimizer"]
    PORT --> SYN["Synthesis Agent\nGemini"]
    SYN --> JSON["Cited JSON response"]
```

The graph has a fixed, inspectable harness. The Supervisor decides which specialist nodes are active; inactive nodes return immediately. We intentionally do not add planner, reflection, replay, or autonomous retry agents.

LangGraph is the runtime source of truth. Langflow is an importable visual companion for explanation and review.

## Key behavior

### Five-year queries

`How has AAPL's financial performance been over the last 5 years?` is routed to the Market Agent with exactly one period parameter:

```json
{
  "ticker": "AAPL",
  "period": "5y",
  "interval": "1d"
}
```

The agent compacts the daily series into observation count, start/end close, and total return before synthesis.

### Infeasible constraints

The challenge portfolio's `minDividendYield: 2.0` constraint is normally infeasible for AAPL, MSFT, and GOOGL. The optimizer does not invent a valid allocation. It returns:

- `status: "infeasible"`;
- the violated constraints with required, actual, and shortfall values;
- the nearest candidate from the 5% allocation grid.

Requests are limited to six unique holdings. Candidate allocations are streamed rather than retained in memory and the search has a hard 100,000-candidate budget.

### Explainability and tracing

The system records structured information that can be inspected safely:

- Supervisor routing flags and short rationale labels;
- graph node transitions and LangChain/LangGraph run names;
- MCP tool names and bounded retry outcomes;
- document/page/URL source references;
- deterministic portfolio calculations;
- warnings, failures, status, and duration.

Gemini returns structured atomic claims with one or more source IDs per claim; the application renders the cited answer deterministically. Unsupported IDs and analyses with no citable specialist evidence are rejected instead of being presented as grounded output.

Private chain-of-thought is neither returned nor logged. It is not a reliable audit artifact and may contain sensitive prompt context. The structured decisions and evidence above are the supported explanation surface.

## Requirements

- Node.js 22 or newer.
- npm 11 or compatible.
- Docker Desktop or a local Chroma server.
- Python 3.11+ and `uvx` for Yahoo Finance MCP when running outside Docker.
- Gemini API key.
- Tavily API key (the free plan requires no credit card).

## Local setup

1. Create the environment file:

   ```bash
   cp .env.example .env
   ```

2. Add `GEMINI_API_KEY` and `TAVILY_API_KEY` to `.env`. Do not commit `.env` or place API keys in MCP URLs.

   When validating Compose configuration, use `docker compose config --quiet`; the normal verbose form can print interpolated environment values.

3. Install dependencies:

   ```bash
   npm install
   ```

4. Start Chroma:

   ```bash
   docker compose up -d chroma
   ```

5. Put the supplied PDF, Markdown, or text reports under `data/documents`, then ingest them:

   ```bash
   npm run ingest -- --path data/documents
   ```

6. Start the API:

   ```bash
   npm run start:dev
   ```

Open:

- API: `http://localhost:3000`
- Swagger: `http://localhost:3000/api-docs`
- Health: `http://localhost:3000/health`
- Chroma: `http://localhost:8000`

The API can start and serve health/Swagger without credentials. Gemini, MCP, and Chroma clients are created lazily on the first analysis request; missing configuration then produces a controlled error response.

## Docker setup

```bash
cp .env.example .env
# Add the two required API keys.
docker compose up --build
```

The app image includes Node.js, Python, pinned `uv`, and the lockfile-pinned Tavily MCP `0.2.22` package. Tavily runs locally over stdio and receives its credential only through the child-process environment. Yahoo Finance MCP is fetched from a pinned commit rather than a moving branch. Chroma data is stored in the `chroma_data` volume. Local documents are mounted read-only at `/app/data/documents`.

To ingest from the running app image:

```bash
docker compose run --rm app npm run ingest -- --path data/documents
```

## API

### `POST /api/v1/analyze`

Portfolio and constraints are optional, but they must be provided together.

```bash
curl -X POST http://localhost:3000/api/v1/analyze \
  -H 'Content-Type: application/json' \
  -d '{
    "query": "Optimize this portfolio",
    "portfolio": [
      { "ticker": "AAPL", "shares": 100 },
      { "ticker": "MSFT", "shares": 50 },
      { "ticker": "GOOGL", "shares": 25 }
    ],
    "constraints": {
      "maxRisk": "medium",
      "minDividendYield": 2.0,
      "sector": "technology"
    }
  }'
```

The response contains:

- `requestId` and `durationMs`;
- `completed` or `partial` status;
- cited answer and citation IDs;
- optional `portfolioRecommendation`;
- per-agent results;
- document, market, and news sources;
- warnings and Supervisor decision metadata.

### `GET /health`

Returns `{"status":"ok"}` when the API process is ready.

### `GET /api-docs`

Interactive Swagger documentation.

## Document ingestion and RAG

The ingestion command recursively accepts `.pdf`, `.md`, and `.txt` files. PDFs are extracted page by page. Text is split into overlapping chunks with deterministic IDs, embedded by Gemini, and upserted into the `financial-reports` Chroma collection.

Every retrieved result retains:

- source file;
- page number when applicable;
- chunk number;
- excerpt;
- similarity score.

The table-driven Jest evaluation sends all five challenge queries through the production document loader, ingestion service, Chroma adapter, and retriever. It uses deterministic test embeddings and an in-memory Chroma-compatible collection, then asserts that an expected report appears in the result set. It requires no network credentials.

## Langflow visual workflow

Import [`docs/langflow/financial-intelligence-flow.json`](docs/langflow/financial-intelligence-flow.json) from the Langflow project page using **Upload a flow** or drag and drop it into Langflow. The file uses Langflow's exported flow shape (`data.nodes`, `data.edges`, and viewport metadata).

The companion is deliberately locked and non-executable. It documents the production LangGraph node sequence without creating a second orchestration implementation that could drift from the TypeScript runtime.

## Tests and quality gates

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm audit --omit=dev
```

Important test groups include:

- MCP configuration, stdio sessions, reuse, retry, and close behavior;
- five-year Market Agent routing;
- PDF loading, chunking, embeddings, and Chroma mapping;
- five-query RAG retrieval evaluation;
- LangGraph routing, skipped nodes, and partial failure behavior;
- feasible and infeasible portfolio scenarios;
- NestJS health and analysis endpoint e2e tests;
- safe API error formatting.

## Project layout

```text
src/
  ai/              Gemini/LangChain structured generation
  analysis/        NestJS API and response service
  cli/             Document ingestion command
  market/          Yahoo Finance Market Agent
  mcp/             MCP session and stdio adapters
  news/            Tavily Search News Agent
  orchestration/   Supervisor and LangGraph workflow
  portfolio/       Deterministic constraint optimizer
  rag/             PDF loading, embeddings, Chroma, retrieval
  synthesis/       Evidence-only final answer agent
test/evals/        RAG acceptance evaluation
docs/langflow/     Importable visual companion
```

## Environment variables

| Variable                 | Required               | Purpose                                    |
| ------------------------ | ---------------------- | ------------------------------------------ |
| `GEMINI_API_KEY`         | For analysis/ingestion | Gemini generation and embeddings           |
| `GEMINI_MODEL`           | No                     | Structured synthesis model                 |
| `GEMINI_EMBEDDING_MODEL` | No                     | Document/query embedding model             |
| `TAVILY_API_KEY`         | For news analysis      | Tavily Search MCP                          |
| `CHROMA_URL`             | No                     | Chroma server URL                          |
| `PORT`                   | No                     | NestJS port, default `3000`                |
| `MCP_TIMEOUT_MS`         | No                     | MCP connect/tool deadline, default `15000` |
| `LANGSMITH_TRACING`      | No                     | Enable LangSmith traces                    |
| `LANGSMITH_API_KEY`      | When tracing           | LangSmith credential                       |
| `LANGSMITH_PROJECT`      | No                     | Trace project name                         |

## External integrations

Yahoo MCP is revision-pinned in `src/mcp/mcp-server-config.ts`, while Tavily MCP is exact-version pinned in `package.json` and `package-lock.json` for reproducible demos. The first Yahoo MCP launch still requires network access so `uvx` can populate its cache.
MCP connections and tool calls use a configurable deadline, one bounded transient retry, shared in-flight sessions, and best-effort bounded cleanup. Yahoo responses are validated so the upstream server's plain-text error messages cannot be cited as market data.

- [Yahoo Finance MCP](https://github.com/Alex2Yang97/yahoo-finance-mcp)
- [Tavily MCP](https://docs.tavily.com/documentation/mcp)
- [LangGraph.js](https://docs.langchain.com/oss/javascript/langgraph/overview)
- [Chroma](https://docs.trychroma.com/guides/deploy/docker)
- [Langflow flow import](https://docs.langflow.org/concepts-flows-import)
