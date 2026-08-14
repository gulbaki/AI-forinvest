import { createMcpServerConfigs } from './mcp-server-config.js';

describe('createMcpServerConfigs', () => {
  it('builds Yahoo and Brave stdio server configurations', () => {
    const configs = createMcpServerConfigs({ braveApiKey: 'brave-test-key' });

    expect(configs['yahoo-finance']).toMatchObject({
      command: 'uvx',
      args: [
        '--from',
        'git+https://github.com/Alex2Yang97/yahoo-finance-mcp',
        'yahoo-finance-mcp',
      ],
    });
    expect(configs['brave-search'].command).toBe('npx');
    expect(configs['brave-search'].args).toEqual([
      '-y',
      '@brave/brave-search-mcp-server',
      '--transport',
      'stdio',
    ]);
    expect(configs['brave-search'].env?.BRAVE_API_KEY).toBe('brave-test-key');
  });
});
