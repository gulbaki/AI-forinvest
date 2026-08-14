import { SupervisorRouter } from './supervisor-router.js';

describe('SupervisorRouter', () => {
  const router = new SupervisorRouter();

  it('selects the five-year market period for the performance case', () => {
    expect(
      router.route(
        "How has AAPL's financial performance been over the last 5 years?",
      ),
    ).toEqual({
      runMarket: true,
      runRag: true,
      runNews: false,
      period: '5y',
      rationale: ['historical-or-portfolio-data', 'company-document-context'],
    });
  });

  it('routes latest-news queries to the News Agent', () => {
    expect(
      router.route('What do the latest news say about the portfolio?'),
    ).toMatchObject({
      runNews: true,
      period: '1y',
    });
  });
});
