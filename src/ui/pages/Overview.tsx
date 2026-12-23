'use client';
import { ArrowRight, CalendarClock, Check, Circle, Hourglass, MailQuestion } from 'lucide-react';
import Link from 'next/link';
import { Badge, Card, Meter } from '../kit.tsx';
import { daysSince, fmtDate, today, usePerson } from '../shell.tsx';

export function Overview() {
  const { id, d, t, jobs, companies, lang } = usePerson();
  const steps: [boolean, string, string, string][] = [
    [
      d.profile.experience.length > 0 || d.profile.education.length > 0,
      t('Traer su información', 'Bring your information'),
      t(
        'Importe su CV o LinkedIn, o llene el perfil.',
        'Import your CV or LinkedIn, or fill in the profile.',
      ),
      '/profile',
    ],
    [
      !!d.profile.contact.name && !d.issues.some((i) => i.level === 'error'),
      t('Revisar el perfil', 'Review the profile'),
      t('Corrija lo que la app marca.', 'Fix what the app flags.'),
      '/profile',
    ],
    [
      d.goals.targets.some((x) => x.trim()),
      t('Definir su objetivo', 'Set your goal'),
      t('Qué puesto quiere, hoy o más adelante.', 'The role you want, now or later.'),
      '/career',
    ],
    [
      !!d.career,
      t('Analizar su carrera', 'Analyze your career'),
      t('A qué puede aplicar y qué le falta.', 'What you can apply for and what is missing.'),
      '/career',
    ],
    [
      !!d.cv,
      t('Crear su CV general', 'Create your general CV'),
      t('Elija plantilla, edítelo y descárguelo.', 'Pick a template, edit and download it.'),
      '/cv',
    ],
    [
      !!d.linkedin,
      t('Mejorar LinkedIn', 'Improve LinkedIn'),
      t('Textos sugeridos para copiar.', 'Suggested texts to copy.'),
      '/career?tab=linkedin',
    ],
    [
      !!jobs?.length,
      t('Analizar una vacante', 'Analyze a job'),
      t('Vea si encaja y adapte su CV.', 'See if you fit and tailor your CV.'),
      '/jobs',
    ],
  ];
  const done = steps.filter((s) => s[0]).length,
    next = steps.find((s) => !s[0]);
  const apply = jobs?.filter((j) => j.decision === 'apply').length ?? 0;
  const day = today(),
    open = (jobs ?? []).filter(
      (j) => j.stage === 'applied' || j.stage === 'in_process' || j.stage === 'offer',
    );
  const todo = [
    ...open
      .filter((j) => j.next.date && j.next.date <= day)
      .map((j) => ({
        key: `n${j.id}`,
        href: `/jobs/${j.id}`,
        icon: CalendarClock,
        title: j.next.text || t('Próximo paso', 'Next step'),
        sub: `${j.title} · ${j.company}`,
        badge: (
          <Badge tone={j.next.date < day ? 'danger' : 'warning'}>
            {j.next.date < day ? t('Vencido', 'Overdue') : t('Hoy', 'Today')}
          </Badge>
        ),
      })),
    ...(d.config.followUpDays
      ? open
          .filter((j) => !j.next.date && daysSince(j.lastAt) >= d.config.followUpDays)
          .map((j) => ({
            key: `f${j.id}`,
            href: `/jobs/${j.id}`,
            icon: MailQuestion,
            title: t(
              `Sin noticias hace ${daysSince(j.lastAt)} días: puede escribir un seguimiento`,
              `No news for ${daysSince(j.lastAt)} days: you could follow up`,
            ),
            sub: `${j.title} · ${j.company}`,
            badge: <Badge>{t('Sugerencia', 'Suggestion')}</Badge>,
          }))
      : []),
    ...Object.values(companies)
      .filter((c) => c.waitUntil && c.waitUntil <= day && daysSince(c.waitUntil) <= 30)
      .map((c) => ({
        key: `c${c.name}`,
        href: '/jobs',
        icon: Hourglass,
        title: t(`Ya puede volver a aplicar a ${c.name}`, `You can reapply to ${c.name}`),
        sub: t(`Esperaba hasta ${fmtDate(c.waitUntil, lang)}`, `Waited until ${fmtDate(c.waitUntil, lang)}`),
        badge: null,
      })),
  ];
  return (
    <div className="page">
      <div className="stack-sm">
        <h1>
          {t('Hola', 'Hi')}, {d.config.name.split(' ')[0]}
        </h1>
        <p className="muted">
          {next
            ? t('Este es su siguiente paso.', 'This is your next step.')
            : t('Todo listo. Siga con sus vacantes.', 'All set. Keep going with your jobs.')}
        </p>
      </div>
      {next && (
        <Link
          href={`/p/${id}${next[3]}`}
          className="card row"
          style={{ textDecoration: 'none', color: 'inherit', borderColor: 'var(--primary)' }}
        >
          <div className="grow">
            <h2>{next[1]}</h2>
            <p className="muted">{next[2]}</p>
          </div>
          <span className="btn primary">
            {t('Empezar', 'Start')}
            <ArrowRight aria-hidden />
          </span>
        </Link>
      )}
      {todo.length > 0 && (
        <Card
          title={t('Qué hacer hoy', 'To do today')}
          action={<span className="muted small">{todo.length}</span>}
        >
          <ul className="today">
            {todo.map(({ key, href, icon: I, title, sub, badge }) => (
              <li key={key}>
                <Link href={`/p/${id}${href}`}>
                  <span
                    className="ti"
                    aria-hidden
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: 'var(--muted)',
                      display: 'grid',
                      placeItems: 'center',
                      flex: 'none',
                    }}
                  >
                    <I size={16} />
                  </span>
                  <span className="grow">
                    <b>{title}</b>
                    <div className="small muted">{sub}</div>
                  </span>
                  {badge}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card
        title={t('Su avance', 'Your progress')}
        action={
          <span className="muted small">
            {done} {t('de', 'of')} {steps.length}
          </span>
        }
      >
        <Meter value={done} max={steps.length} label={`${done} / ${steps.length}`} />
        <ul className="list" style={{ listStyle: 'none', padding: 0 }}>
          {steps.map(([ok, title, , href]) => (
            <li key={title}>
              <Link
                href={`/p/${id}${href}`}
                className="row"
                style={{ color: 'inherit', textDecoration: 'none' }}
              >
                {ok ? (
                  <span className="st meets">
                    <Check aria-hidden />
                  </span>
                ) : (
                  <Circle size={20} color="var(--input)" aria-hidden />
                )}
                <span className="grow" style={ok ? { color: 'var(--fg-muted)' } : undefined}>
                  {title}
                </span>
                <span className="sr">{ok ? t('hecho', 'done') : t('pendiente', 'pending')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      {!!jobs?.length && (
        <div className="grid">
          {(
            [
              [jobs.length, t('Vacantes', 'Jobs')],
              [apply, t('Recomendadas para aplicar', 'Recommended to apply')],
              [open.length, t('Procesos abiertos', 'Open processes')],
            ] as const
          ).map(([v, l]) => (
            <div className="card stat" key={l}>
              <span className="v">{v}</span>
              <span className="l">{l}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
