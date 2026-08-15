import { parseDocumentMetadataManifest } from './document-metadata.js';

describe('document metadata manifest', () => {
  it('validates financial metadata by document filename', () => {
    expect(
      parseDocumentMetadataManifest({
        'cdn-dynmedia-1.microsoft.com.pdf': {
          ticker: 'MSFT',
          company: 'Microsoft',
          year: 2023,
          documentType: 'annual-report',
        },
      }),
    ).toEqual({
      'cdn-dynmedia-1.microsoft.com.pdf': {
        ticker: 'MSFT',
        company: 'Microsoft',
        year: 2023,
        documentType: 'annual-report',
      },
    });
  });

  it('rejects invalid ticker metadata', () => {
    expect(() =>
      parseDocumentMetadataManifest({
        'report.pdf': {
          ticker: 'msft',
          company: 'Microsoft',
          year: 2023,
          documentType: 'annual-report',
        },
      }),
    ).toThrow();
  });
});
