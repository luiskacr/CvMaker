/** Next.js calls this once when the server starts: it launches the background jobs (company monitor). */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startScheduler } = await import('./server/services/scheduler.ts');
    startScheduler();
  }
}
