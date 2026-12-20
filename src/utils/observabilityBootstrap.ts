import { reconcileAnalyticsConsent } from './analytics';
import { reconcileSentryConsent } from './sentry';

export async function reconcileObservability(telemetryEnabled: boolean): Promise<void> {
  const results = await Promise.allSettled([
    reconcileSentryConsent(telemetryEnabled),
    reconcileAnalyticsConsent(telemetryEnabled),
  ]);

  const sources = ['Sentry', 'Analytics'];
  const failures = results.flatMap((result, index) => {
    if (result.status !== 'rejected') return [];
    const label = `${sources[index]} unavailable`;
    const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
    return !reason || reason === sources[index] || reason === label
      ? [label]
      : [`${label}: ${reason}`];
  });

  if (failures.length > 0) {
    throw new Error(`Observability reconciliation failed: ${failures.join('; ')}`);
  }
}
