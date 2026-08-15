import { createMcpServerConfigs } from './mcp-server-config.js';

describe('createMcpServerConfigs', () => {
  it('builds Yahoo and Tavily stdio server configurations', () => {
    const configs = createMcpServerConfigs({
      tavilyApiKey: 'tavily-test-key',
    });

    expect(configs['yahoo-finance']).toMatchObject({
      command: 'uvx',
      args: [
        '--with',
        'mcp<2',
        '--from',
        'git+https://github.com/Alex2Yang97/yahoo-finance-mcp@241e52316729474cabfb3e338a74c0e6ad4b25e0',
        'yahoo-finance-mcp',
      ],
    });
    expect(configs['tavily-search'].command).toBe('node');
    const tavilyArgs = configs['tavily-search'].args ?? [];
    expect(tavilyArgs[0]).toMatch(
      /node_modules\/tavily-mcp\/build\/index\.js$/,
    );
    expect(configs['tavily-search'].env?.TAVILY_API_KEY).toBe(
      'tavily-test-key',
    );
    expect(tavilyArgs.join(' ')).not.toContain('tavily-test-key');
  });
});
