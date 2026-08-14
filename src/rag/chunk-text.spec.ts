import { chunkText } from './chunk-text.js';

describe('chunkText', () => {
  it('splits text with the requested overlap', () => {
    expect(chunkText('abcdefghij', { chunkSize: 6, overlap: 2 })).toEqual([
      'abcdef',
      'efghij',
    ]);
  });

  it('rejects overlap that is not smaller than the chunk size', () => {
    expect(() => chunkText('text', { chunkSize: 4, overlap: 4 })).toThrow(
      'overlap must be smaller than chunkSize',
    );
  });
});
