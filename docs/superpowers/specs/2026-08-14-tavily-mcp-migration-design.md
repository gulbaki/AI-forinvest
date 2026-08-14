# Tavily MCP Migration Design

## Goal

Replace Brave Search MCP with Tavily MCP while preserving the challenge's Web Search MCP requirement, cited news results, and the existing production-minded resilience behavior.

## Decisions

- Run the official Tavily MCP server locally over stdio with a pinned npm package version.
- Pass the credential only through the child process environment as `TAVILY_API_KEY`.
- Do not place the key in a remote MCP URL, command argument, source file, log, or committed configuration.
- Remove the Brave MCP dependency and `BRAVE_API_KEY` configuration.
- Use Tavily search for the News Agent. Crawl, extract, map, and research remain available from the MCP server but are outside this challenge's runtime scope.

## Architecture

`RuntimeWorkflowProvider` will validate `TAVILY_API_KEY` and pass it to `createMcpServerConfigs`. The existing `StdioMcpSessionFactory` and `ManagedMcpToolClient` will start and manage the Tavily child process with the same connection deadline, tool-call deadline, bounded retry, session sharing, and cleanup behavior used for Yahoo Finance MCP.

The News Agent will call the Tavily search tool with a combined portfolio/query search string and recent-news parameters. It will normalize Tavily results into the existing `AgentResult` contract:

- summary containing compact titled excerpts;
- `news` sources containing stable response-local IDs, titles, URLs, and excerpts;
- a warning when Tavily returns no citable URLs.

The LangGraph node sequence and public NestJS API response shape will not change.

## Error Handling

- Missing or blank `TAVILY_API_KEY` fails runtime configuration validation without exposing the credential.
- MCP transport timeouts and transient failures use the existing bounded retry policy.
- MCP error results are rejected by the managed client.
- A structurally valid response without citable URLs produces a News Agent warning; if no specialist supplies any evidence, the workflow returns the existing grounded-analysis service error.

## Testing

- Environment schema accepts Tavily and rejects missing credentials.
- MCP server configuration starts the pinned Tavily package and passes the key only in `env`.
- News Agent tests mirror Tavily's real MCP result shape and verify query arguments, summaries, URLs, and warnings.
- Existing orchestration, API, RAG, portfolio, lint, type-check, and build gates must remain green.
- A live smoke test will verify one recent portfolio-news query after the rotated key is present locally.

## Delivery Updates

Update `.env.example`, Docker/runtime dependency installation, README integration/setup sections, and package lockfiles. Remove Brave-specific code, configuration, documentation, and dependencies. No secret values are committed.
