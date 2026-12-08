export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureMissedCheckoutMonitorStarted } = await import('@/lib/missed-checkout-notifier');
    ensureMissedCheckoutMonitorStarted();
  }
}
