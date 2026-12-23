import { dailyBackup } from './backup.ts';
import { dailyMonitor } from './monitor.ts';

type Job = { name: string; run: () => Promise<unknown> };
const jobs: Job[] = [
  { name: 'copia diaria', run: dailyBackup },
  { name: 'revisar empresas', run: dailyMonitor },
];
/** Otras partes de la app registran tareas periódicas aquí (por ejemplo, revisar páginas de empleo). */
export const schedule = (name: string, run: () => Promise<unknown>) => {
  if (!jobs.some((j) => j.name === name)) jobs.push({ name, run });
};

let started = false;
/** Corre cada hora mientras la app está abierta; cada tarea decide si le toca. */
export function startScheduler() {
  if (started || process.env.CVMAKER_NO_SCHEDULER) return;
  started = true;
  const tick = async () => {
    for (const j of jobs) {
      try {
        await j.run();
      } catch (e) {
        console.error(`[programador] ${j.name}:`, (e as Error).message);
      }
    }
  };
  setTimeout(tick, 15_000).unref();
  setInterval(tick, 3600_000).unref();
}
