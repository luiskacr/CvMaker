'use client';
import { Bot, Check, Clock, ExternalLink, Inbox, Settings, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { InboxItem } from '../../lib/schema.ts';
import { api } from '../api.ts';
import { Badge, Button, Callout, Empty, Fold, PageHeader, Segmented, Skeleton, useToast } from '../kit.tsx';
import { fmtDate, usePerson } from '../shell.tsx';

type View = 'new' | 'later' | 'done';
export function InboxPage() {
  const { id, t, lang, reloadJobs, reloadInbox } = usePerson(),
    toast = useToast(),
    router = useRouter();
  const [items, setItems] = useState<InboxItem[] | null>(null),
    [view, setView] = useState<View>('new'),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const load = useCallback(
    () => api<InboxItem[]>(`/${id}/inbox`).then(setItems, (e) => setError(e.message)),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (i: InboxItem, action: 'accept' | 'later' | 'dismissed' | 'new') => {
    setBusy(i.id);
    setError('');
    try {
      const r = await api<InboxItem>(`/${id}/inbox/${i.id}/${action}`, 'POST');
      await load();
      reloadInbox();
      if (action === 'accept') {
        reloadJobs();
        toast(t('Agregada a Vacantes', 'Added to Jobs'));
        router.push(`/p/${id}/jobs/${r.jobId}`);
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };
  const list = (items ?? []).filter((i) =>
    view === 'done' ? i.status === 'accepted' || i.status === 'dismissed' : i.status === view,
  );
  const count = (v: View) =>
    (items ?? []).filter((i) =>
      v === 'done' ? i.status === 'accepted' || i.status === 'dismissed' : i.status === v,
    ).length;
  return (
    <div className="page">
      <PageHeader
        title={t('Bandeja', 'Inbox')}
        description={t(
          'Vacantes que le propusieron sus agentes. Usted decide cuáles entran a Vacantes.',
          'Jobs proposed by your agents. You decide which ones go into Jobs.',
        )}
      >
        <Link className="btn ghost" href={`/p/${id}/settings#agentes`}>
          <Settings aria-hidden />
          {t('Conectar agentes', 'Connect agents')}
        </Link>
      </PageHeader>
      <Segmented
        label={t('Filtrar', 'Filter')}
        value={view}
        onChange={setView}
        items={[
          ['new', `${t('Nuevas', 'New')} ${count('new')}`, Inbox],
          ['later', `${t('Después', 'Later')} ${count('later')}`, Clock],
          ['done', `${t('Resueltas', 'Done')} ${count('done')}`, Check],
        ]}
      />
      {error && <Callout tone="danger" title={error} />}
      {items === null ? (
        <Skeleton h={120} />
      ) : !list.length ? (
        <Empty
          icon={Bot}
          title={
            view === 'new'
              ? t('No hay propuestas nuevas', 'No new proposals')
              : t('Nada por aquí', 'Nothing here')
          }
          action={
            view === 'new' && !items.length ? (
              <Link className="btn primary" href={`/p/${id}/settings#agentes`}>
                {t('Conectar un agente', 'Connect an agent')}
              </Link>
            ) : undefined
          }
        >
          {t(
            'Un agente (Claude Code, Codex u otro) puede buscar vacantes y enviarlas aquí. No puede ver su perfil ni postular por usted.',
            'An agent (Claude Code, Codex or another) can find jobs and send them here. It cannot see your profile or apply for you.',
          )}
        </Empty>
      ) : (
        <div className="stack-sm">
          {list.map((i) => (
            <div className="card stack-sm" key={i.id}>
              <div className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                <div className="grow stack-sm" style={{ gap: 2 }}>
                  <h2>{i.title}</h2>
                  <span className="muted">{[i.company, i.location].filter(Boolean).join(' · ')}</span>
                </div>
                {i.status === 'accepted' && <Badge tone="success">{t('Agregada', 'Added')}</Badge>}
                {i.status === 'dismissed' && <Badge>{t('Descartada', 'Dismissed')}</Badge>}
              </div>
              <p className="small muted">
                <Bot size={12} aria-hidden /> {i.agent} · {fmtDate(i.receivedAt, lang)}
              </p>
              {i.duplicateOf && (
                <Callout
                  tone="warning"
                  title={
                    i.duplicateOf.startsWith('job:')
                      ? t('Parece una vacante que ya guardó', 'Looks like a job you already saved')
                      : t('Parece repetida en la bandeja', 'Looks repeated in the inbox')
                  }
                >
                  {i.duplicateOf.startsWith('job:') && (
                    <Link href={`/p/${id}/jobs/${i.duplicateOf.slice(4)}`}>
                      {t('Ver la vacante', 'View the job')}
                    </Link>
                  )}
                </Callout>
              )}
              {i.note && (
                <p>
                  <span className="small muted">{t('Por qué se la propone', 'Why it was proposed')}: </span>
                  {i.note}
                </p>
              )}
              <Fold summary={<span className="grow">{t('Texto de la vacante', 'Job description')}</span>}>
                <div style={{ whiteSpace: 'pre-wrap', maxHeight: 360, overflow: 'auto' }}>{i.text}</div>
              </Fold>
              <div className="row">
                {i.status === 'accepted' ? (
                  <Link className="btn secondary" href={`/p/${id}/jobs/${i.jobId}`}>
                    {t('Abrir vacante', 'Open job')}
                  </Link>
                ) : (
                  <>
                    <Button
                      variant="primary"
                      icon={Check}
                      loading={busy === i.id}
                      onClick={() => act(i, 'accept')}
                    >
                      {t('Me interesa', 'Interested')}
                    </Button>
                    {i.status !== 'later' && (
                      <Button icon={Clock} disabled={!!busy} onClick={() => act(i, 'later')}>
                        {t('Después', 'Later')}
                      </Button>
                    )}
                    {i.status === 'dismissed' ? (
                      <Button variant="ghost" disabled={!!busy} onClick={() => act(i, 'new')}>
                        {t('Recuperar', 'Restore')}
                      </Button>
                    ) : (
                      <Button variant="ghost" icon={X} disabled={!!busy} onClick={() => act(i, 'dismissed')}>
                        {t('Descartar', 'Dismiss')}
                      </Button>
                    )}
                  </>
                )}
                {i.url && (
                  <a className="btn ghost" href={i.url} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden />
                    {t('Ver anuncio', 'View post')}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
