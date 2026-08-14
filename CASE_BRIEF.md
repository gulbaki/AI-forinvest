# Multi-Agent Financial Intelligence System with RAG

## 24-Hour TypeScript/Node.js Challenge

## Executive Summary

Develop an AI-driven financial advisor system for a portfolio manager. The system should:

- Fetch real-time market data (Yahoo Finance MCP)
- Perform intelligent search within company reports and documentation (RAG)
- Conduct news and market analysis (Web Search MCP)
- Combine all information using multi-agent orchestration
- Support Langflow visual workflow

## Challenge Objectives

### Must-Have (Required)

- MCP integration (Yahoo Finance + Web Search)
- Vector database setup (Chroma/Pinecone)
- RAG pipeline (document embedding + retrieval)
- Multi-agent system
- Orchestration
- TypeScript type safety
- Error handling and logging

### Should-Have (Desired)

- API server (Express)
- Unit tests (Jest)

### Nice-to-Have (Bonus)

- Trace
- Document upload pipeline
- Web UI (React/Next.js)
- Monitoring and metrics

## Sample Data and Test Cases

### Test Portfolio

```json
{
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
}
```

### Sample RAG Documents

- AAPL 10-K (2023) — 50 pages
- MSFT Annual Report (2023) — 45 pages
- Industry Analysis Report — 20 pages
- Historical Performance Analysis — 30 pages

### Test Queries

1. "How has AAPL's financial performance been over the last 5 years?"
2. "What are MSFT's risk factors?"
3. "What trends are being seen in the Tech sector?"
4. "Optimize this portfolio"
5. "What do the latest news say about the portfolio?"

## Deliverables

### Required

1. GitHub or GitLab repository (public or shared)
2. Working implementation (no hardcoded credentials)
3. README with setup instructions
4. Environment template (`.env.example`)
5. Test files (Jest)
6. Docker setup

### Optional

1. API documentation (Swagger)
2. Performance benchmarks

## Financial APIs

- Yahoo Finance Docs: <https://github.com/Alex2Yang97/yahoo-finance-mcp>

## Success Criteria

- System starts without errors
- All agents work seamlessly together
- RAG retrieval returns relevant documents and accuracy is verified with test queries
- API returns formatted JSON response
- Error handling for edge cases
- Clean, idiomatic TypeScript
- Good documentation
- Tests demonstrate key functionality

## Status

Saved for later analysis. No solution design or technical analysis has been performed yet.
