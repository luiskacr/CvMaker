'use client';
import { Briefcase, ChevronRight, Lock, Plus, Sparkles, Upload, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, apiRoot } from '../api.ts';
import { ConfigFields, type ConfigValue } from '../fields.tsx';
import { Button, Callout, Card, Skeleton } from '../kit.tsx';
import { browserLanguage, initials } from '../format.ts';
import { Logo } from '../Logo.tsx';
import { requestTour, tourSeen } from '../tour.tsx';
import { DEFAULT_LANG, translator } from '../../core/i18n.ts';

export function Home() {
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null);
  const [v, set] = useState<ConfigValue>({
    name: '',
    uiLanguage: DEFAULT_LANG,
    cvLanguage: DEFAULT_LANG,
    market: '',
    markets: [],
  });
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false),
    [tour, setTour] = useState(true);
  const t = translator(v.uiLanguage);
  // Start in the browser's language when there is a locale for it.
  useEffect(() => {
    const lang = browserLanguage();
    set((x) => ({ ...x, uiLanguage: lang, cvLanguage: lang }));
    // Offered by default the first time; afterwards it stays available to see the tour again.
    setTour(!tourSeen());
  }, []);
  useEffect(() => {
    api<{ id: string; name: string }[]>('').then(
      (p) => {
        setPeople(p);
        setAdding(!p.length);
      },
      (e) => setError(e.message),
    );
  }, []);
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const { id } = await api<{ id: string }>('', 'POST', v);
      requestTour(tour);
      location.href = `/p/${id}`;
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };
  return (
    <main className="home">
      <div className="stack-sm">
        <Logo size={40} />
        <h1>CvMaker</h1>
        <p className="muted">{t('home.yourProfileCvAndApplicationsOn')}</p>
      </div>
      {people === null && !error && <Skeleton h={56} />}
      {people?.length === 0 && (
        <section className="welcome" aria-label={t('home.howItWorks')}>
          {(
            [
              [UserRound, t('home.welcomeProfileTitle'), t('home.welcomeProfileText')],
              [Briefcase, t('home.welcomeJobsTitle'), t('home.welcomeJobsText')],
              [Sparkles, t('home.welcomeAiTitle'), t('home.welcomeAiText')],
              [Lock, t('home.welcomePrivateTitle'), t('home.welcomePrivateText')],
            ] as const
          ).map(([Icon, title, text]) => (
            <div key={title} className="welcome-item">
              <span className="welcome-icon" aria-hidden>
                <Icon />
              </span>
              <div>
                <b>{title}</b>
                <p className="small muted">{text}</p>
              </div>
            </div>
          ))}
        </section>
      )}
      {!!people?.length && (
        <section className="stack-sm">
          <h2>{t('home.profiles')}</h2>
          {people.map((p) => (
            <a className="person" key={p.id} href={`/p/${p.id}`}>
              <span className="avatar" aria-hidden>
                {initials(p.name)}
              </span>
              <span className="grow">{p.name}</span>
              <ChevronRight size={16} className="muted" aria-hidden />
            </a>
          ))}
          {!adding && (
            <div>
              <Button variant="ghost" icon={Plus} onClick={() => setAdding(true)}>
                {t('home.addAnotherPerson')}
              </Button>
            </div>
          )}
        </section>
      )}
      <label className="btn ghost" style={{ justifySelf: 'start' }}>
        <Upload aria-hidden />
        {t('home.importDataFromAnotherComputerZip')}
        <input
          type="file"
          hidden
          accept=".zip"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setError('');
            try {
              const form = new FormData();
              form.set('file', f);
              await apiRoot('/data/import', 'POST', form);
              setPeople(await api(''));
              setAdding(false);
            } catch (x) {
              setError((x as Error).message);
            }
          }}
        />
      </label>
      {adding && (
        <Card title={t('home.createProfile')}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <ConfigFields v={v} set={set} t={t} />
            <label className="check">
              <input type="checkbox" checked={tour} onChange={(e) => setTour(e.target.checked)} />
              <span>
                {t('home.showTour')}
                <span className="small muted block">{t('home.showTourHint')}</span>
              </span>
            </label>
            <p className="muted small">{t('home.eachPersonHasSeparateDataAnyone')}</p>
            <div>
              <button className="btn primary" disabled={!v.name.trim() || busy}>
                {t('home.createProfile')}
              </button>
            </div>
          </form>
        </Card>
      )}
      {error && <Callout tone="danger" title={error} />}
    </main>
  );
}
