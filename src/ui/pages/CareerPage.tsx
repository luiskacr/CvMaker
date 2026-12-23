'use client';
import {
  ArrowUpRight,
  Banknote,
  Compass,
  IdCard,
  Plus,
  Search,
  Sparkles,
  Target,
  Telescope,
} from 'lucide-react';
import { marketOf } from '../../lib/markets.ts';
import { GrowthCard, SaveGrowth } from '../growth.tsx';
import { SalaryTab } from './SalaryPage.tsx';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { CareerResult, ExploreResult } from '../../lib/schema.ts';
import { AiTask } from '../AiTask.tsx';
import { api } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Card,
  Empty,
  Field,
  PageHeader,
  Tabs,
  useAutosave,
  useToast,
} from '../kit.tsx';
import { LinkedinTab } from './LinkedinPage.tsx';
import { SaveState, usePerson } from '../shell.tsx';

type Tab = 'goal' | 'explore' | 'linkedin' | 'salary';
export function CareerPage() {
  const { t } = usePerson(),
    params = useSearchParams(),
    router = useRouter(),
    path = usePathname();
  const q = params.get('tab'),
    tab: Tab = q === 'explore' || q === 'linkedin' || q === 'salary' ? q : 'goal';
  return (
    <div className="page">
      <PageHeader
        title={t('Carrera', 'Career')}
        description={t(
          'Dónde está hoy, qué otros puestos le calzan, cómo mostrarlo en LinkedIn y cuánto pedir.',
          'Where you are today, what other roles fit you, how to show it on LinkedIn and what to ask for.',
        )}
      />
      <Tabs
        label={t('Secciones de carrera', 'Career sections')}
        value={tab}
        onChange={(k) => router.replace(k === 'goal' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['goal', t('Objetivo', 'Goal'), Target],
          ['explore', t('Explorar puestos', 'Explore roles'), Telescope],
          ['linkedin', t('Mejorar LinkedIn', 'Improve LinkedIn'), IdCard],
          ['salary', t('Salario', 'Salary'), Banknote],
        ]}
      />
      {tab === 'goal' ? (
        <Goal />
      ) : tab === 'explore' ? (
        <Explore />
      ) : tab === 'linkedin' ? (
        <LinkedinTab />
      ) : (
        <SalaryTab />
      )}
    </div>
  );
}

function Goal() {
  const { id, d, patch, t } = usePerson();
  const [g, setG] = useState(d.goals);
  const clean = (v: typeof g) => ({ ...v, targets: v.targets.map((x) => x.trim()).filter(Boolean) });
  const save = useAutosave(g, async (v) => {
    await api(`/${id}/goals`, 'PUT', clean(v));
    patch({ goals: clean(v) });
  });
  const c = d.career;
  const groups = [
    ['ready', t('Listo ahora', 'Ready now'), 'success'],
    ['reachable', t('Alcanzable', 'Reachable'), 'info'],
    ['bridge', t('Puente', 'Stepping stone'), 'primary'],
    ['future', t('A futuro', 'Future'), ''],
  ] as const;
  const types = {
    experience: t('Experiencia', 'Experience'),
    education: t('Estudios', 'Education'),
    certification: t('Certificación', 'Certification'),
    language: t('Idioma', 'Language'),
    unwritten: t('Falta escribirlo', 'Not written down'),
  };
  return (
    <>
      <Card title={t('Su objetivo', 'Your goal')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          <Field
            label={t('Puestos que quiere', 'Roles you want')}
            hint={t('Uno por línea. Puede ser a futuro.', 'One per line. It can be for later.')}
          >
            <textarea
              className="input"
              rows={2}
              value={g.targets.join('\n')}
              onChange={(e) => setG({ ...g, targets: e.target.value.split('\n') })}
              placeholder="Engineering Manager"
            />
          </Field>
          <Field
            label={t('Condiciones', 'Conditions')}
            hint={t(
              'Horario, modalidad, plazo o lo que no quiere.',
              'Hours, remote, timeline or what you do not want.',
            )}
          >
            <textarea
              className="input"
              rows={2}
              value={g.notes}
              onChange={(e) => setG({ ...g, notes: e.target.value })}
            />
          </Field>
        </div>
        <AiTask<CareerResult>
          path={`/${id}`}
          task="career"
          t={t}
          refine={!!c}
          icon={Compass}
          variant={c ? 'secondary' : 'primary'}
          label={c ? t('Analizar de nuevo', 'Analyze again') : t('Analizar mi carrera', 'Analyze my career')}
          before={() => api(`/${id}/goals`, 'PUT', clean(g))}
          onResult={(career) => patch({ career })}
        />
      </Card>
      <GrowthCard />
      {!c ? (
        <Empty icon={Target} title={t('Todavía no hay análisis', 'No analysis yet')}>
          {t(
            'Defina su objetivo y pida el análisis. Verá a qué puestos puede aplicar y qué le falta.',
            'Set your goal and request the analysis. You will see which roles fit and what is missing.',
          )}
        </Empty>
      ) : (
        <>
          <Card>
            <div className="row" style={{ alignItems: 'start' }}>
              <div className="grow stack-sm">
                <span className="muted small">{t('Su perfil hoy', 'Your profile today')}</span>
                <h2 style={{ fontSize: 20 }}>{c.current.title}</h2>
                <p>{c.current.summary}</p>
              </div>
              <Badge tone="primary">{c.current.level}</Badge>
            </div>
            {!!c.questions.length && (
              <Callout title={t('Preguntas para precisar', 'Questions to refine it')}>
                <ul style={{ paddingLeft: 18 }}>
                  {c.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </Callout>
            )}
          </Card>
          <section className="stack-sm">
            <h2>{t('A qué puede aplicar', 'What you can apply for')}</h2>
            <div className="lanes">
              {groups.map(([k, l, tone]) => {
                const f = c.fits.filter((x) => x.group === k);
                return (
                  <div className="lane" key={k}>
                    <div className="row between">
                      <Badge tone={tone}>{l}</Badge>
                      <span className="muted small">{f.length}</span>
                    </div>
                    {f.map((x, i) => (
                      <div className="card stack-sm" key={i}>
                        <b>{x.role}</b>
                        <p className="small">{x.why}</p>
                        {!!x.missing.length && (
                          <p className="small muted">
                            {t('Falta', 'Missing')}: {x.missing.join('; ')}
                          </p>
                        )}
                      </div>
                    ))}
                    {!f.length && <p className="muted small">—</p>}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="stack-sm">
            <h2>{t('Plan de mejora', 'Improvement plan')}</h2>
            <div className="stack-sm">
              {c.gaps.map((g, i) => (
                <div className="card stack-sm" key={i}>
                  <div className="row">
                    <h3 className="grow">{g.gap}</h3>
                    <Badge tone={g.type === 'unwritten' ? 'info' : 'warning'}>{types[g.type]}</Badge>
                    <SaveGrowth topic={g.gap} detail={g.action} source="career" t={t} />
                  </div>
                  <p className="muted small">
                    {t('Para', 'For')}: {g.target} · {g.why}
                  </p>
                  <div className="grid">
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <span className="small muted">{t('Qué hacer', 'What to do')}</span>
                      <p>{g.action}</p>
                    </div>
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <span className="small muted">
                        <ArrowUpRight size={12} aria-hidden /> {t('Cómo demostrarlo', 'How to prove it')}
                      </span>
                      <p>{g.proof}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

/** Al revés que el objetivo: con su perfil, ¿qué otros puestos existen y cuáles están creciendo? */
function Explore() {
  const { id, d, patch, t } = usePerson(),
    toast = useToast(),
    r = d.explore;
  const [ask, setAsk] = useState('');
  const places = d.config.markets.slice(0, 3).map((m) => marketOf(m));
  const trend = {
    established: [t('Establecido', 'Established'), ''],
    growing: [t('En crecimiento', 'Growing'), 'info'],
    emerging: [t('Emergente', 'Emerging'), 'primary'],
  } as const;
  const fits = [
    ['strong', t('Encaja bien', 'Strong fit'), 'success'],
    ['partial', t('Encaje parcial', 'Partial fit'), 'warning'],
    ['stretch', t('Requiere preparación', 'Needs preparation'), ''],
  ] as const;
  const ev = new Map<string, string>();
  d.profile.experience.forEach((x) => {
    ev.set(x.id, `${x.title}, ${x.company}`);
    x.bullets.forEach((b) => ev.set(b.id, b.text));
  });
  d.profile.skills.forEach((x) => ev.set(x.id, `${x.label}: ${x.text}`));
  const addTarget = async (title: string) => {
    if (d.goals.targets.some((x) => x.toLowerCase().includes(title.toLowerCase())))
      return toast(t('Ya está en sus objetivos', 'Already in your goals'));
    const goals = { ...d.goals, targets: [...d.goals.targets.filter((x) => x.trim()), title] };
    await api(`/${id}/goals`, 'PUT', goals);
    patch({ goals });
    toast(t('Agregado a sus objetivos', 'Added to your goals'));
  };
  return (
    <>
      <Card title={t('¿Dónde más encaja su perfil?', 'Where else does your profile fit?')}>
        <p className="muted">
          {t(
            'La IA busca puestos distintos de su título y sus objetivos, incluidos títulos nuevos o en crecimiento, y le dice qué de su experiencia aplica y qué le falta.',
            'AI looks for roles other than your title and goals, including new or growing titles, and tells you what applies and what is missing.',
          )}
        </p>
        <Field
          label={t('¿Algún puesto que quiera validar? (opcional)', 'Any role you want to check? (optional)')}
          hint={t(
            'Por ejemplo: Forward Deployed Engineer, Solutions Engineer, AI Engineer.',
            'For example: Forward Deployed Engineer, Solutions Engineer, AI Engineer.',
          )}
        >
          <input className="input" value={ask} onChange={(e) => setAsk(e.target.value)} />
        </Field>
        <AiTask<ExploreResult>
          path={`/${id}`}
          task="explore"
          t={t}
          refine={!!r}
          icon={Telescope}
          variant={r ? 'secondary' : 'primary'}
          label={r ? t('Explorar de nuevo', 'Explore again') : t('Explorar puestos', 'Explore roles')}
          body={() => ({ extra: ask })}
          onResult={(explore) => patch({ explore })}
        />
      </Card>
      {!r ? (
        <Empty
          icon={Telescope}
          title={t('Descubra puestos que no había considerado', 'Discover roles you had not considered')}
        >
          {t(
            'Útil si su título no describe todo lo que sabe hacer, o si aparecieron puestos nuevos en su área.',
            'Useful if your title does not describe everything you do, or if new roles appeared in your field.',
          )}
        </Empty>
      ) : (
        <>
          <Callout
            tone="info"
            title={t('Confirme la demanda con búsquedas reales', 'Confirm demand with real searches')}
          >
            {r.note ||
              t(
                'Las tendencias vienen de la IA y pueden estar desactualizadas.',
                'Trends come from the AI and may be outdated.',
              )}{' '}
            {t(
              'Use los botones de búsqueda para ver cuántas vacantes hay hoy en su país.',
              'Use the search buttons to see how many openings exist today in your country.',
            )}
          </Callout>
          {fits.map(([k, label, tone]) => {
            const list = r.roles.filter((x) => x.fit === k);
            return (
              !!list.length && (
                <section className="stack-sm" key={k}>
                  <h2 className="row">
                    {label}
                    <Badge tone={tone}>{list.length}</Badge>
                  </h2>
                  <div
                    className="grid"
                    style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(320px,1fr))' }}
                  >
                    {list.map((x) => {
                      const kw = x.keywords[0] || x.title;
                      return (
                        <div className="card stack-sm" key={x.title} style={{ padding: 16 }}>
                          <div className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                            <h3 className="grow" style={{ fontSize: 15 }}>
                              {x.title}
                            </h3>
                            <Badge
                              tone={trend[x.trend][1]}
                              icon={x.trend === 'emerging' ? Sparkles : undefined}
                            >
                              {trend[x.trend][0]}
                            </Badge>
                          </div>
                          {!!x.aka.length && (
                            <p className="small muted">
                              {t('También', 'Also')}: {x.aka.join(' · ')}
                            </p>
                          )}
                          <p className="small">{x.why}</p>
                          {x.evidence
                            .filter((e) => ev.has(e))
                            .slice(0, 3)
                            .map((e) => (
                              <span key={e} className="small muted">
                                ↳ {ev.get(e)}
                              </span>
                            ))}
                          {!!x.gaps.length && (
                            <p className="small">
                              <span className="muted">{t('Le falta', 'Missing')}: </span>
                              {x.gaps.join('; ')}
                            </p>
                          )}
                          {!!x.industries.length && <p className="small muted">{x.industries.join(' · ')}</p>}
                          {x.pitch && <p className="small diff-new">{x.pitch}</p>}
                          <div className="row" style={{ marginTop: 'auto' }}>
                            {places.map((m) => (
                              <a
                                key={m.id}
                                className="btn secondary sm"
                                target="_blank"
                                rel="noreferrer"
                                href={`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(kw)}&location=${encodeURIComponent(m.place)}`}
                              >
                                <Search aria-hidden />
                                LinkedIn{places.length > 1 ? ` · ${t(m.es, m.en)}` : ''}
                              </a>
                            ))}
                            <a
                              className="btn ghost sm"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/search?q=${encodeURIComponent(`"${kw}" ${t('empleo', 'jobs')} ${places.map((m) => m.place).join(' OR ')}`)}`}
                            >
                              <Search aria-hidden />
                              Google
                            </a>
                            <Button size="sm" variant="ghost" icon={Plus} onClick={() => addTarget(x.title)}>
                              {t('A mis objetivos', 'To my goals')}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )
            );
          })}
          <p className="muted small">
            {t(
              'Abrir una búsqueda no comparte datos con LinkedIn ni Google: solo abre la página con esas palabras.',
              'Opening a search does not share data with LinkedIn or Google: it only opens the page with those words.',
            )}
          </p>
        </>
      )}
    </>
  );
}
