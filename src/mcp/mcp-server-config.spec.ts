import { createMcpServerConfigs } from './mcp-server-config.js';

describe('createMcpServerConfigs', () => {
  it('builds Yahoo and Brave stdio server configurations', () => {
    const configs = createMcpServerConfigs({ braveApiKey: 'brave-test-key' });

    expect(configs['yahoo-finance']).toMatchObject({
      command: 'uvx',
      args: [
        '--from',
        'git+https://github.com/Alex2Yang97/yahoo-finance-mcp@241e52316729474cabfb3e338a74c0e6ad4b25e0',
        'yahoo-finance-mcp',
      ],
    });
    expect(configs['brave-search'].command).toBe('npx');
    expect(configs['brave-search'].args).toEqual([
      '-y',
      '@brave/brave-search-mcp-server@2.1.0',
      '--transport',
      'stdio',
    ]);
    expect(configs['brave-search'].env?.BRAVE_API_KEY).toBe('brave-test-key');
  });
});
