# Financial Intelligence System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task-by-task. Apply `superpowers:test-driven-development` to every production behavior.

**Goal:** Deliver a small, explainable, production-minded multi-agent financial intelligence API within the challenge constraints.

**Architecture:** A NestJS API invokes a controlled LangGraph workflow. A Supervisor routes requests to isolated Market, RAG, and News agents; a deterministic Portfolio Agent calculates portfolio results; a Synthesis Agent returns a cited response.

**Tech Stack:** TypeScript, NestJS, LangGraph.js, LangChain.js, Gemini, MCP, Chroma, Jest, LangSmith, Docker Compose, Langflow.

## Global Constraints

- Keep the graph simple; do not add planner, reflection, checkpoint, replay, or autonomous retry agents.
- Use strict TypeScript and runtime validation.
- Keep credentials outside source control.
- Use TDD for production behavior.
- Preserve document/page or URL citations.

## Tasks

1. Create the strict NestJS project foundation, configuration validation, logging, Jest, lint, type-check, and Swagger dependencies.
2. Define narrow Gemini, MCP, vector-store, and agent contracts with test fakes.
3. Implement Yahoo Finance and Brave Search MCP adapters with timeouts and bounded retries.
4. Implement local PDF/Markdown/TXT ingestion, Gemini embeddings, Chroma retrieval, and citation metadata.
5. Add a table-driven Jest retrieval test for all five challenge queries and expected documents.
6. Implement the LangGraph Supervisor and specialist agents. Verify that five-year performance routes `period: "5y"` to the Market Agent.
7. Implement deterministic portfolio metrics and five-percent-step constrained optimization. Return `infeasible`, violated constraints, and the nearest candidate when no feasible allocation exists.
8. Add the NestJS analyze and health endpoints, DTO validation, structured errors, partial responses, and Swagger UI.
9. Add LangSmith tracing plus sanitized structured execution metadata.
10. Add Docker Compose, the importable Langflow visual flow, `.env.example`, and an English README.
11. Run the five case queries, full Jest suite, lint, type-check, build, and Docker smoke test before completion.

## Public Interface

- `POST /api/v1/analyze`
- `GET /health`
- `GET /api-docs`
- `npm run ingest -- --path data/documents`

The analysis response includes request ID, completed/partial status, answer, optional portfolio recommendation, per-agent results, sources, warnings, and timings.

## Acceptance Tests

- A five-year AAPL query sends `period: "5y"` to Yahoo Finance MCP.
- Each challenge retrieval case returns at least one expected document in its result set.
- Portfolio weights are non-negative and total 100 percent.
- The sample two-percent minimum dividend constraint returns an infeasible result with violations and the nearest candidate when appropriate.
- MCP, Gemini, and Chroma failures produce controlled JSON responses.
- Tests, lint, type-check, build, and Docker smoke test pass with fresh evidence.

