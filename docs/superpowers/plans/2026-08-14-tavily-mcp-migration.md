# Tavily MCP Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Brave Search MCP with pinned Tavily MCP and retain cited, resilient live-news analysis without exposing credentials.

**Architecture:** The existing stdio MCP lifecycle remains unchanged. Runtime configuration launches the locally installed `tavily-mcp@0.2.22` package with `TAVILY_API_KEY` in the child environment, and the News Agent parses Tavily's real text response (`Title`, `URL`, `Content`) into the existing `AgentResult` contract.

**Tech Stack:** TypeScript 5.9, Node.js 22, NestJS 11, MCP SDK 1.30, `tavily-mcp@0.2.22`, Jest 29, Docker.

## Global Constraints

- Never place a Tavily key in source, command arguments, URLs, logs, tests, or committed configuration.
- Run Tavily locally over stdio with exactly `tavily-mcp@0.2.22` installed as a production dependency.
- Keep the public NestJS API and LangGraph node sequence unchanged.
- Use only `tavily_search`; extract, crawl, map, and research stay outside runtime scope.
- Preserve MCP deadlines, one bounded transient retry, in-flight session sharing, and bounded cleanup.
- Preserve the untracked user file `.gitignore copy` without reading, editing, staging, or deleting it.

---

### Task 1: Tavily Runtime Configuration

**Files:**
- Modify: `src/config/environment.spec.ts`
- Modify: `src/config/environment.ts`
- Modify: `src/mcp/mcp-server-config.spec.ts`
- Modify: `src/mcp/mcp-server-config.ts`
- Modify: `src/mcp/mcp-tool.port.ts`
- Modify: `src/orchestration/runtime-workflow.provider.ts`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Consumes: `EnvironmentSchema`, `createMcpServerConfigs`, `McpServerConfigs`.
- Produces: required `TAVILY_API_KEY: string`, server ID `'tavily-search'`, and `createMcpServerConfigs({ tavilyApiKey: string })`.

- [ ] **Step 1: Write failing environment and MCP configuration tests**

Update the environment fixtures to provide `TAVILY_API_KEY: 'tavily-test-key'` and assert `BRAVE_API_KEY` is absent. Replace the Brave server expectations with:

```ts
const configs = createMcpServerConfigs({
  tavilyApiKey: 'tavily-test-key',
});

expect(configs['tavily-search'].command).toBe('node');
expect(configs['tavily-search'].args[0]).toMatch(
  /node_modules\/tavily-mcp\/build\/index\.js$/,
);
expect(configs['tavily-search'].env?.TAVILY_API_KEY).toBe(
  'tavily-test-key',
);
expect(configs['tavily-search'].args.join(' ')).not.toContain(
  'tavily-test-key',
);
```

- [ ] **Step 2: Run tests and verify the migration contract fails**

Run:

```bash
npm test -- src/config/environment.spec.ts src/mcp/mcp-server-config.spec.ts --runInBand
```

Expected: FAIL because the production schema/config still requires Brave and has no `tavily-search` server.

- [ ] **Step 3: Install the pinned Tavily package and remove Brave**

Run:

```bash
npm uninstall @brave/brave-search-mcp-server
npm install --save-exact tavily-mcp@0.2.22
```

Verify `package.json` contains `"tavily-mcp": "0.2.22"` and no Brave dependency.

- [ ] **Step 4: Implement minimal environment and stdio configuration**

Change the server union:

```ts
export interface McpToolRequest {
  server: 'yahoo-finance' | 'tavily-search';
  tool: string;
  arguments: Record<string, unknown>;
}
```

Require `TAVILY_API_KEY` in `EnvironmentSchema`, remove `BRAVE_API_KEY`, and create this server configuration:

```ts
import { resolve } from 'node:path';

export const TAVILY_MCP_VERSION = '0.2.22';

'tavily-search': {
  command: 'node',
  args: [resolve('node_modules/tavily-mcp/build/index.js')],
  env: {
    ...getDefaultEnvironment(),
    TAVILY_API_KEY: input.tavilyApiKey,
  },
}
```

Update `RuntimeWorkflowProvider` to pass `environment.TAVILY_API_KEY`.

- [ ] **Step 5: Run focused tests**

Run:

```bash
npm test -- src/config/environment.spec.ts src/mcp/mcp-server-config.spec.ts src/mcp/stdio-mcp-session-factory.spec.ts --runInBand
```

Expected: PASS.

- [ ] **Step 6: Commit runtime configuration**

```bash
git add package.json package-lock.json src/config/environment.ts src/config/environment.spec.ts src/mcp/mcp-tool.port.ts src/mcp/mcp-server-config.ts src/mcp/mcp-server-config.spec.ts src/orchestration/runtime-workflow.provider.ts
git commit -m "feat: replace brave mcp with tavily"
```

---

### Task 2: Tavily News Result Adapter

**Files:**
- Modify: `src/news/news-agent.spec.ts`
- Modify: `src/news/news-agent.ts`

**Interfaces:**
- Consumes: Tavily MCP tool `tavily_search` with `{ query, search_depth, topic, time_range, max_results, include_raw_content }`.
- Produces: unchanged `Promise<AgentResult>` with cited `news` sources.

- [ ] **Step 1: Write a failing characterization test using Tavily's real text shape**

Use one MCP text content block:

```ts
const responseText = `Detailed Results:

Title: Apple launches new product
URL: https://example.com/apple-news
Content: The launch may affect future revenue.

Title: Analysts discuss Apple demand
URL: https://example.com/apple-demand
Content: Demand expectations changed.`;
```

Assert the agent calls:

```ts
expect(callTool).toHaveBeenCalledWith({
  server: 'tavily-search',
  tool: 'tavily_search',
  arguments: {
    query: 'AAPL What is the latest news?',
    search_depth: 'basic',
    topic: 'general',
    time_range: 'week',
    max_results: 10,
    include_raw_content: false,
  },
});
```

Assert both URLs, titles, and content snippets are returned as `news-1` and `news-2` sources.

- [ ] **Step 2: Run the News Agent test and verify failure**

Run:

```bash
npm test -- src/news/news-agent.spec.ts --runInBand
```

Expected: FAIL because the agent still calls Brave and cannot parse Tavily's formatted text.

- [ ] **Step 3: Implement the Tavily text parser and tool call**

Add a focused parser that splits result blocks beginning with `Title:` and reads the next `URL:` and `Content:` fields. Ignore incomplete blocks so an item can never become a citation without both title and URL.

Use this call:

```ts
const response = await this.mcp.callTool({
  server: 'tavily-search',
  tool: 'tavily_search',
  arguments: {
    query: searchQuery,
    search_depth: 'basic',
    topic: 'general',
    time_range: 'week',
    max_results: 10,
    include_raw_content: false,
  },
});
```

Retain the existing JSON/structured-content parser as a compatibility fallback, then parse `extractMcpTexts(response)` using the Tavily parser. Preserve the existing warning when no citable URLs exist.

- [ ] **Step 4: Add and run the empty-result regression test**

Add a response containing only `Detailed Results:` and assert `sources` is empty and warnings contain `News response did not contain citable URLs.`

Run:

```bash
npm test -- src/news/news-agent.spec.ts --runInBand
```

Expected: PASS.

- [ ] **Step 5: Commit the News Agent adapter**

```bash
git add src/news/news-agent.ts src/news/news-agent.spec.ts
git commit -m "feat: parse tavily news evidence"
```

---

### Task 3: Delivery Files and Live Verification

**Files:**
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `Dockerfile` only if dependency execution requires an image change after build verification
- Modify: `CASE_BRIEF.md` only if it incorrectly names Brave as a requirement

**Interfaces:**
- Consumes: local `.env` with non-empty `GEMINI_API_KEY` and rotated `TAVILY_API_KEY`.
- Produces: reproducible setup instructions and a live cited news response.

- [ ] **Step 1: Update environment and documentation**

Replace every user-facing Brave reference with Tavily. Document:

```env
TAVILY_API_KEY=
```

State that Tavily runs locally over stdio, version `0.2.22` is lockfile-pinned, credentials stay in the child environment, and the free plan does not require a credit card. Keep LangSmith optional.

- [ ] **Step 2: Prove no Brave implementation references remain**

Run:

```bash
rg -n "BRAVE_API_KEY|brave_news_search|brave-search-mcp|brave-search" src test package.json package-lock.json .env.example README.md Dockerfile
```

Expected: no matches.

- [ ] **Step 3: Run all static and automated quality gates**

Run:

```bash
npm run format
npm test
npm run lint
npm run typecheck
npm run build
npm audit --omit=dev
docker compose config --quiet
```

Expected: all commands exit 0, all Jest suites pass, audit reports zero production vulnerabilities, and Compose validation prints no interpolated secret values.

- [ ] **Step 4: Verify local secrets without printing them**

Parse `.env` and report only whether `GEMINI_API_KEY` and `TAVILY_API_KEY` are non-empty. Confirm `.env` remains ignored by Git. Never print values or lengths.

- [ ] **Step 5: Run a live Tavily news smoke test**

With Chroma running, start the built API using `.env`, call `/health`, then POST:

```json
{
  "query": "What is the latest news about AAPL?"
}
```

Expected: HTTP 200, a non-empty cited answer, at least one `news` source with an HTTP(S) URL, and Supervisor `runNews: true`.

- [ ] **Step 6: Commit delivery updates**

```bash
git add .env.example README.md Dockerfile CASE_BRIEF.md
git commit -m "docs: document tavily web search setup"
```

- [ ] **Step 7: Request final code review and verify repository state**

Review the migration diff for secret exposure, MCP contract drift, parser correctness, and Docker reproducibility. Re-run affected gates after any fix. Confirm `.env` is ignored and `.gitignore copy` remains untouched.
