# AGENTS.md

## Objective

Build a small, explainable, production-minded financial intelligence system for the 24-hour TypeScript/Node.js challenge described in `CASE_BRIEF.md`.

## Required Workflow

- Use the Superpowers workflow while developing.
- Execute approved tasks with `superpowers:executing-plans`.
- Use `superpowers:test-driven-development` for every production behavior: write a failing test, verify the failure, add the smallest implementation, verify the pass, then refactor.
- Use `superpowers:systematic-debugging` before changing code in response to a bug or unexpected failure.
- Use `superpowers:verification-before-completion` before claiming a task or the project is complete.
- Do not implement production behavior before its failing test exists.
- Documentation, generated scaffolding, and static configuration do not require behavior tests.

## Architecture

Keep the runtime workflow intentionally small:

```text
NestJS API
    -> Supervisor
    -> Market Agent / RAG Agent / News Agent
    -> Portfolio Agent
    -> Synthesis Agent
```

- LangGraph is the only runtime orchestrator.
- Each specialist agent may access only its own adapter/tool.
- Market data comes through Yahoo Finance MCP.
- News comes through Brave Search MCP.
- Document retrieval uses Gemini embeddings and Chroma.
- Portfolio calculations are deterministic TypeScript; the LLM only explains calculated results.
- Langflow is a visual companion artifact, not a second runtime orchestrator.

## Engineering Rules

- Enable TypeScript `strict`; do not use explicit `any`.
- Validate HTTP DTOs and LLM structured outputs at runtime.
- Keep LLM, MCP, vector store, and clock dependencies behind narrow interfaces so tests can use fakes.
- Prefer focused modules and functions with one responsibility.
- Keep agent context scoped to the agent's task.
- Never hardcode credentials. Load them from environment variables and document them in `.env.example`.
- Do not log secrets or raw internal chain-of-thought.
- Trace structured agent decisions, node transitions, tool calls, source IDs, calculations, retries, errors, and timings.
- Return partial results with warnings when one optional source fails; use a structured error when the request cannot be answered.
- Every factual financial claim must be traceable to a market observation, document/page, or news URL.

## Required Behaviors

- The Market Agent accepts one `period` parameter. A five-year performance query must use `period: "5y"`.
- RAG accuracy is verified by a table-driven Jest test covering the five challenge queries and expected documents.
- If portfolio constraints are infeasible, return the violated constraints and the nearest candidate instead of fabricating a feasible portfolio or failing.

## Quality Gate

Before completing work, run the repository's full test, lint, type-check, build, and Docker smoke-test commands. Report the actual output; never infer success from an earlier or partial command.

