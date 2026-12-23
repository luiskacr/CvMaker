/** Background jobs. Runs every hour while the app is open; each job decides whether it is due. */
import { dailyCompanyCheck } from './company-monitor.ts';

type ScheduledJob = { name: string; run: () => Promise<unknown> };
const jobs: ScheduledJob[] = [{ name: 'company monitor', run: dailyCompanyCheck }];

let started = false;

export function startScheduler() {
  if (started || process.env.CVMAKER_NO_SCHEDULER) return;
  started = true;
  const tick = async () => {
    for (const job of jobs) {
      try {
        await job.run();
      } catch (e) {
        console.error(`[scheduler] ${job.name}:`, (e as Error).message);
      }
    }
  };
  setTimeout(tick, 15_000).unref();
  setInterval(tick, 3600_000).unref();
}
