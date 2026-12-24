'use client';
/**
 * Help: the in-app manual (src/core/manual.ts). Each step can open its page ("Go") or open it and point at
 * the element ("Show me", highlighted by the tour). The guided tour can be replayed from here.
 */
import {
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarDays,
  ExternalLink,
  FileText,
  LifeBuoy,
  ListChecks,
  MessagesSquare,
  MousePointerClick,
  PlayCircle,
  Rocket,
  Search,
  Shield,
  Sparkles,
  User,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MANUAL, searchManual, type ManualStep } from '../../core/manual.ts';
import { AiBadge } from '../ai.tsx';
import { Button, Empty, PageHeader } from '../kit.tsx';
import { usePerson } from '../shell.tsx';
import { showMeUrl, startTour } from '../tour.tsx';

const ICONS: Record<string, LucideIcon> = {
  start: Rocket,
  ai: Sparkles,
  profile: User,
  cv: FileText,
  jobs: Briefcase,
  track: ListChecks,
  calendar: CalendarDays,
  search: Search,
  interview: MessagesSquare,
  career: Sparkles,
  analysis: BarChart3,
  data: Shield,
  trouble: LifeBuoy,
};

export function HelpPage() {
  const { id, t } = usePerson();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(MANUAL[0].id);
  // A link to /help#topic opens that topic.
  useEffect(() => {
    const fromHash = () => {
      const hash = location.hash.slice(1);
      if (MANUAL.some((m) => m.id === hash)) setSelected(hash);
    };
    fromHash();
    addEventListener('hashchange', fromHash);
    return () => removeEventListener('hashchange', fromHash);
  }, []);
  const topics = searchManual(query, t);
  const topic = topics.find((m) => m.id === selected) ?? topics[0];
  const choose = (topicId: string) => {
    setSelected(topicId);
    history.replaceState(null, '', `#${topicId}`);
  };
  const go = (step: ManualStep) => `/p/${id}${step.href ?? ''}`;

  return (
    <div className="page">
      <PageHeader title={t('common.help')} description={t('manual.description')}>
        <Button icon={PlayCircle} onClick={() => startTour(t)}>
          {t('manual.replayTour')}
        </Button>
      </PageHeader>
      <input
        className="input"
        type="search"
        placeholder={t('manual.search')}
        aria-label={t('manual.search')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ maxWidth: 420 }}
      />
      {!topic ? (
        <Empty icon={BookOpen} title={t('manual.noResults')} />
      ) : (
        <div className="manual">
          <nav className="manual-topics" aria-label={t('manual.topics')}>
            {topics.map((m) => {
              const Icon = ICONS[m.id] ?? BookOpen;
              return (
                <button
                  key={m.id}
                  type="button"
                  className="nav"
                  aria-current={m.id === topic.id ? 'page' : undefined}
                  onClick={() => choose(m.id)}
                >
                  <Icon aria-hidden />
                  <span className="grow">{t(m.title)}</span>
                </button>
              );
            })}
          </nav>
          <article className="card manual-topic" aria-labelledby="manual-title">
            <h2 id="manual-title" className="row" style={{ gap: 8 }}>
              {t(topic.title)} {topic.ai && <AiBadge t={t} />}
            </h2>
            <p className="muted">{t(topic.intro)}</p>
            <ol className="manual-steps">
              {topic.steps.map((step, i) => (
                <li key={step.text}>
                  <span className="guide-mark" aria-hidden>
                    {i + 1}
                  </span>
                  <span className="grow">{t(step.text)}</span>
                  {step.show !== undefined && (
                    <Button
                      size="sm"
                      icon={MousePointerClick}
                      onClick={() => router.push(showMeUrl(go(step), step.show!, step.text))}
                    >
                      {t('manual.showMe')}
                    </Button>
                  )}
                  {step.href !== undefined && (
                    <Link className="btn ghost sm" href={go(step)}>
                      <ExternalLink aria-hidden />
                      {t('manual.go')}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </article>
        </div>
      )}
    </div>
  );
}
