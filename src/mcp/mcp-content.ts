export function extractMcpText(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('content' in value)) {
    return undefined;
  }

  const content = (value as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return undefined;
  }

  const textItem = content.find(
    (item): item is { type: 'text'; text: string } => {
      if (typeof item !== 'object' || item === null) {
        return false;
      }

      const record = item as Record<string, unknown>;
      return record.type === 'text' && typeof record.text === 'string';
    },
  );

  return textItem?.text;
}

export function extractMcpJson(value: unknown): unknown {
  const text = extractMcpText(value);

  if (text === undefined) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
