'use client';
import { ChevronRight, FileText, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { ConfigFields, type ConfigValue } from '../fields.tsx';
import { Button, Callout, Card, Skeleton } from '../kit.tsx';
import { initials } from '../shell.tsx';

export function Home() {
  const [people, setPeople] = useState<{ id: string; name: string }[] | null>(null);
  const [v, set] = useState<ConfigValue>({
    name: '',
    uiLanguage: 'es',
    cvLanguage: 'es',
    market: 'cr',
    markets: ['cr'],
  });
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false);
  const t = (es: string, en: string) => (v.uiLanguage === 'es' ? es : en);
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
      location.href = `/p/${(await api<{ id: string }>('', 'POST', v)).id}`;
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };
  return (
    <main className="home">
      <div className="stack-sm">
        <span className="logo" style={{ width: 36, height: 36, borderRadius: 10 }}>
          <FileText aria-hidden />
        </span>
        <h1>CvMaker</h1>
        <p className="muted">
          {t(
            'Su perfil, su CV y sus postulaciones, en su computadora.',
            'Your profile, CV and applications, on your computer.',
          )}
        </p>
      </div>
      {people === null && !error && <Skeleton h={56} />}
      {!!people?.length && (
        <section className="stack-sm">
          <h2>{t('Perfiles', 'Profiles')}</h2>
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
                {t('Agregar otra persona', 'Add another person')}
              </Button>
            </div>
          )}
        </section>
      )}
      <label className="btn ghost" style={{ justifySelf: 'start' }}>
        <Upload aria-hidden />
        {t('Importar datos de otra computadora (.zip)', 'Import data from another computer (.zip)')}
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
              await api('/../data/import', 'POST', form);
              setPeople(await api(''));
              setAdding(false);
            } catch (x) {
              setError((x as Error).message);
            }
          }}
        />
      </label>
      {adding && (
        <Card title={t('Crear perfil', 'Create profile')}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <ConfigFields v={v} set={set} t={t} />
            <p className="muted small">
              {t(
                'Cada persona tiene sus datos aparte. Si comparte la computadora, los demás pueden verlos.',
                'Each person has separate data. Anyone using this computer can see it.',
              )}
            </p>
            <div>
              <button className="btn primary" disabled={!v.name.trim() || busy}>
                {t('Crear perfil', 'Create profile')}
              </button>
            </div>
          </form>
        </Card>
      )}
      {error && <Callout tone="danger" title={error} />}
    </main>
  );
}
