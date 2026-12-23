'use client';
import { Bot, Check, Clock, ExternalLink, Inbox, Settings, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { InboxItem } from '../../core/schema.ts';
import { api } from '../api.ts';
import { Badge, Button, Callout, Empty, Fold, PageHeader, Segmented, Skeleton, useToast } from '../kit.tsx';
import { usePerson } from '../shell.tsx';
import { fmtDate } from '../format.ts';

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
        toast(t('inboxPage.addedToJobs'));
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
      <PageHeader title={t('common.inbox')} description={t('inboxPage.jobsProposedByYourAgentsYou')}>
        <Link className="btn ghost" href={`/p/${id}/settings#agentes`}>
          <Settings aria-hidden />
          {t('common.connectAgents')}
        </Link>
      </PageHeader>
      <Segmented
        label={t('inboxPage.filter')}
        value={view}
        onChange={setView}
        items={[
          ['new', `${t('inboxPage.new')} ${count('new')}`, Inbox],
          ['later', `${t('inboxPage.later')} ${count('later')}`, Clock],
          ['done', `${t('inboxPage.done')} ${count('done')}`, Check],
        ]}
      />
      {error && <Callout tone="danger" title={error} />}
      {items === null ? (
        <Skeleton h={120} />
      ) : !list.length ? (
        <Empty
          icon={Bot}
          title={view === 'new' ? t('inboxPage.noNewProposals') : t('inboxPage.nothingHere')}
          action={
            view === 'new' && !items.length ? (
              <Link className="btn primary" href={`/p/${id}/settings#agentes`}>
                {t('inboxPage.connectAnAgent')}
              </Link>
            ) : undefined
          }
        >
          {t('inboxPage.anAgentClaudeCodeCodexOr')}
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
                {i.status === 'accepted' && <Badge tone="success">{t('inboxPage.added')}</Badge>}
                {i.status === 'dismissed' && <Badge>{t('inboxPage.dismissed')}</Badge>}
              </div>
              <p className="small muted">
                <Bot size={12} aria-hidden /> {i.agent} · {fmtDate(i.receivedAt, lang)}
              </p>
              {i.duplicateOf && (
                <Callout
                  tone="warning"
                  title={
                    i.duplicateOf.startsWith('job:')
                      ? t('inboxPage.looksLikeAJobYouAlready')
                      : t('inboxPage.looksRepeatedInTheInbox')
                  }
                >
                  {i.duplicateOf.startsWith('job:') && (
                    <Link href={`/p/${id}/jobs/${i.duplicateOf.slice(4)}`}>{t('inboxPage.viewTheJob')}</Link>
                  )}
                </Callout>
              )}
              {i.note && (
                <p>
                  <span className="small muted">{t('inboxPage.whyItWasProposed')}: </span>
                  {i.note}
                </p>
              )}
              <Fold summary={<span className="grow">{t('common.jobDescription')}</span>}>
                <div style={{ whiteSpace: 'pre-wrap', maxHeight: 360, overflow: 'auto' }}>{i.text}</div>
              </Fold>
              <div className="row">
                {i.status === 'accepted' ? (
                  <Link className="btn secondary" href={`/p/${id}/jobs/${i.jobId}`}>
                    {t('inboxPage.openJob')}
                  </Link>
                ) : (
                  <>
                    <Button
                      variant="primary"
                      icon={Check}
                      loading={busy === i.id}
                      onClick={() => act(i, 'accept')}
                    >
                      {t('inboxPage.interested')}
                    </Button>
                    {i.status !== 'later' && (
                      <Button icon={Clock} disabled={!!busy} onClick={() => act(i, 'later')}>
                        {t('inboxPage.later')}
                      </Button>
                    )}
                    {i.status === 'dismissed' ? (
                      <Button variant="ghost" disabled={!!busy} onClick={() => act(i, 'new')}>
                        {t('inboxPage.restore')}
                      </Button>
                    ) : (
                      <Button variant="ghost" icon={X} disabled={!!busy} onClick={() => act(i, 'dismissed')}>
                        {t('inboxPage.dismiss')}
                      </Button>
                    )}
                  </>
                )}
                {i.url && (
                  <a className="btn ghost" href={i.url} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden />
                    {t('inboxPage.viewPost')}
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
