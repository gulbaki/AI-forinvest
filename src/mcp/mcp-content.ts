export function extractMcpTexts(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || !('content' in value)) {
    return [];
  }

  const content = (value as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return [];
  }

  return content
    .filter((item): item is { type: 'text'; text: string } => {
      if (typeof item !== 'object' || item === null) {
        return false;
      }

      const record = item as Record<string, unknown>;
      return record.type === 'text' && typeof record.text === 'string';
    })
    .map((item) => item.text);
}

export function extractMcpText(value: unknown): string | undefined {
  return extractMcpTexts(value)[0];
}

export function extractMcpJsonValues(value: unknown): unknown[] {
  return extractMcpTexts(value).flatMap((text) => {
    try {
      return [JSON.parse(text) as unknown];
    } catch {
      return [];
    }
  });
}

export function extractMcpJson(value: unknown): unknown {
  return extractMcpJsonValues(value)[0];
}
