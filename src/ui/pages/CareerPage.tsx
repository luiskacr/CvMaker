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
import { marketName, siteSearchUrl } from '../../core/markets.ts';
import { useMarkets } from '../markets.ts';
import { GrowthCard, SaveGrowth } from '../growth.tsx';
import { SalaryTab } from './SalaryPage.tsx';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { CareerResult, ExploreResult } from '../../core/schema.ts';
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
      <PageHeader title={t('common.career')} description={t('careerPage.whereYouAreTodayWhatOther')} />
      <Tabs
        label={t('careerPage.careerSections')}
        value={tab}
        onChange={(k) => router.replace(k === 'goal' ? path : `${path}?tab=${k}`, { scroll: false })}
        items={[
          ['goal', t('careerPage.goal'), Target],
          ['explore', t('careerPage.exploreRoles'), Telescope],
          ['linkedin', t('common.improveLinkedin'), IdCard],
          ['salary', t('common.salary'), Banknote],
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
    ['ready', t('careerPage.readyNow'), 'success'],
    ['reachable', t('careerPage.reachable'), 'info'],
    ['bridge', t('careerPage.steppingStone'), 'primary'],
    ['future', t('careerPage.future'), ''],
  ] as const;
  const types = {
    experience: t('common.experience'),
    education: t('careerPage.education'),
    certification: t('careerPage.certification'),
    language: t('common.language'),
    unwritten: t('careerPage.notWrittenDown'),
  };
  return (
    <>
      <Card title={t('careerPage.yourGoal')} action={<SaveState {...save} t={t} />}>
        <div className="grid">
          <Field label={t('careerPage.rolesYouWant')} hint={t('careerPage.onePerLineItCanBe')}>
            <textarea
              className="input"
              rows={2}
              value={g.targets.join('\n')}
              onChange={(e) => setG({ ...g, targets: e.target.value.split('\n') })}
              placeholder="Engineering Manager"
            />
          </Field>
          <Field label={t('careerPage.conditions')} hint={t('careerPage.hoursRemoteTimelineOrWhatYou')}>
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
          label={c ? t('common.analyzeAgain') : t('careerPage.analyzeMyCareer')}
          before={() => api(`/${id}/goals`, 'PUT', clean(g))}
          onResult={(career) => patch({ career })}
        />
      </Card>
      <GrowthCard />
      {!c ? (
        <Empty icon={Target} title={t('common.noAnalysisYet')}>
          {t('careerPage.setYourGoalAndRequestThe')}
        </Empty>
      ) : (
        <>
          <Card>
            <div className="row" style={{ alignItems: 'start' }}>
              <div className="grow stack-sm">
                <span className="muted small">{t('careerPage.yourProfileToday')}</span>
                <h2 style={{ fontSize: 20 }}>{c.current.title}</h2>
                <p>{c.current.summary}</p>
              </div>
              <Badge tone="primary">{c.current.level}</Badge>
            </div>
            {!!c.questions.length && (
              <Callout title={t('careerPage.questionsToRefineIt')}>
                <ul style={{ paddingLeft: 18 }}>
                  {c.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </Callout>
            )}
          </Card>
          <section className="stack-sm">
            <h2>{t('careerPage.whatYouCanApplyFor')}</h2>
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
                            {t('careerPage.missing')}: {x.missing.join('; ')}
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
            <h2>{t('careerPage.improvementPlan')}</h2>
            <div className="stack-sm">
              {c.gaps.map((g, i) => (
                <div className="card stack-sm" key={i}>
                  <div className="row">
                    <h3 className="grow">{g.gap}</h3>
                    <Badge tone={g.type === 'unwritten' ? 'info' : 'warning'}>{types[g.type]}</Badge>
                    <SaveGrowth topic={g.gap} detail={g.action} source="career" t={t} />
                  </div>
                  <p className="muted small">
                    {t('careerPage.for')}: {g.target} · {g.why}
                  </p>
                  <div className="grid">
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <span className="small muted">{t('common.whatToDo')}</span>
                      <p>{g.action}</p>
                    </div>
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <span className="small muted">
                        <ArrowUpRight size={12} aria-hidden /> {t('careerPage.howToProveIt')}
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

/** The reverse of the goal: given the profile, which other roles exist and which are growing? */
function Explore() {
  const { id, d, patch, t, lang } = usePerson(),
    toast = useToast(),
    r = d.explore;
  const [ask, setAsk] = useState('');
  const { byId } = useMarkets();
  const places = d.config.markets
    .slice(0, 3)
    .map(byId)
    .filter((m) => !!m);
  // Search links use the first site of each market that has its own search URL (LinkedIn in the bundled catalog).
  const searchSite = (m: (typeof places)[number]) => m.sites.find((s) => s.searchUrl);
  const trend = {
    established: [t('careerPage.established'), ''],
    growing: [t('careerPage.growing'), 'info'],
    emerging: [t('careerPage.emerging'), 'primary'],
  } as const;
  const fits = [
    ['strong', t('careerPage.strongFit'), 'success'],
    ['partial', t('careerPage.partialFit'), 'warning'],
    ['stretch', t('careerPage.needsPreparation'), ''],
  ] as const;
  const ev = new Map<string, string>();
  d.profile.experience.forEach((x) => {
    ev.set(x.id, `${x.title}, ${x.company}`);
    x.bullets.forEach((b) => ev.set(b.id, b.text));
  });
  d.profile.skills.forEach((x) => ev.set(x.id, `${x.label}: ${x.text}`));
  const addTarget = async (title: string) => {
    if (d.goals.targets.some((x) => x.toLowerCase().includes(title.toLowerCase())))
      return toast(t('careerPage.alreadyInYourGoals'));
    const goals = { ...d.goals, targets: [...d.goals.targets.filter((x) => x.trim()), title] };
    await api(`/${id}/goals`, 'PUT', goals);
    patch({ goals });
    toast(t('careerPage.addedToYourGoals'));
  };
  return (
    <>
      <Card title={t('careerPage.whereElseDoesYourProfileFit')}>
        <p className="muted">{t('careerPage.aiLooksForRolesOtherThan')}</p>
        <Field
          label={t('careerPage.anyRoleYouWantToCheck')}
          hint={t('careerPage.forExampleForwardDeployedEngineerSolutions')}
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
          label={r ? t('careerPage.exploreAgain') : t('careerPage.exploreRoles')}
          body={() => ({ extra: ask })}
          onResult={(explore) => patch({ explore })}
        />
      </Card>
      {!r ? (
        <Empty icon={Telescope} title={t('careerPage.discoverRolesYouHadNotConsidered')}>
          {t('careerPage.usefulIfYourTitleDoesNot')}
        </Empty>
      ) : (
        <>
          <Callout tone="info" title={t('careerPage.confirmDemandWithRealSearches')}>
            {r.note || t('careerPage.trendsComeFromTheAiAnd')} {t('careerPage.useTheSearchButtonsToSee')}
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
                              {t('careerPage.also')}: {x.aka.join(' · ')}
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
                              <span className="muted">{t('careerPage.missing2')}: </span>
                              {x.gaps.join('; ')}
                            </p>
                          )}
                          {!!x.industries.length && <p className="small muted">{x.industries.join(' · ')}</p>}
                          {x.pitch && <p className="small diff-new">{x.pitch}</p>}
                          <div className="row" style={{ marginTop: 'auto' }}>
                            {places.map((m) => {
                              const site = searchSite(m);
                              return (
                                site && (
                                  <a
                                    key={m.id}
                                    className="btn secondary sm"
                                    target="_blank"
                                    rel="noreferrer"
                                    href={siteSearchUrl(site, kw, m)}
                                  >
                                    <Search aria-hidden />
                                    {site.name}
                                    {places.length > 1 ? ` · ${marketName(m, lang)}` : ''}
                                  </a>
                                )
                              );
                            })}
                            <a
                              className="btn ghost sm"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/search?q=${encodeURIComponent(`"${kw}" ${t('careerPage.jobs')} ${places.map((m) => m.place).join(' OR ')}`)}`}
                            >
                              <Search aria-hidden />
                              Google
                            </a>
                            <Button size="sm" variant="ghost" icon={Plus} onClick={() => addTarget(x.title)}>
                              {t('careerPage.toMyGoals')}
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
          <p className="muted small">{t('careerPage.openingASearchDoesNotShare')}</p>
        </>
      )}
    </>
  );
}
