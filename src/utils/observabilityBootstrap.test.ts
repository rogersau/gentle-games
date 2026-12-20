import { reconcileAnalyticsConsent } from './analytics';
import { reconcileSentryConsent } from './sentry';
import { reconcileObservability } from './observabilityBootstrap';

jest.mock('./analytics', () => ({
  reconcileAnalyticsConsent: jest.fn(() => Promise.resolve()),
}));

jest.mock('./sentry', () => ({
  reconcileSentryConsent: jest.fn(() => Promise.resolve()),
}));

describe('reconcileObservability', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('throws a labeled aggregated error when both consent reconcilers fail', async () => {
    jest.mocked(reconcileSentryConsent).mockRejectedValueOnce(new Error('Sentry unavailable'));
    jest
      .mocked(reconcileAnalyticsConsent)
      .mockRejectedValueOnce(new Error('Analytics unavailable'));

    await expect(reconcileObservability(true)).rejects.toThrow(
      'Observability reconciliation failed: Sentry unavailable; Analytics unavailable',
    );
  });

  it('still reconciles analytics opt-out when Sentry reconciliation rejects', async () => {
    jest.mocked(reconcileSentryConsent).mockRejectedValueOnce(new Error('Sentry unavailable'));

    await expect(reconcileObservability(false)).rejects.toThrow(
      'Observability reconciliation failed: Sentry unavailable',
    );
    expect(reconcileAnalyticsConsent).toHaveBeenCalledWith(false);
  });
});
