export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startDbKeepalive } = await import('@/lib/db');
    startDbKeepalive();
    const { ensureMissedCheckoutMonitorStarted } = await import('@/lib/missed-checkout-notifier');
    ensureMissedCheckoutMonitorStarted();
    const { startStaleRecordAutoDeleteMonitor } = await import('@/lib/auto-delete-stale');
    startStaleRecordAutoDeleteMonitor();
  }
}
