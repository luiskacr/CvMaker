'use client';
import { GitCommitHorizontal, GitCompare, RotateCcw, Save } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { compareDocs, type Row } from '../core/compare.ts';
import type { Letter } from '../core/schema.ts';
import type { Cv } from '../core/schema.ts';
import { api, type T } from './api.ts';
import { Badge, Button, Dialog, useConfirm, useToast } from './kit.tsx';

type V = { id: string; at: string; message: string };
/** Git-like history: save a version with a message, compare, and go back without losing anything. */
export function Versions({
  base,
  t,
  lang,
  current,
  before,
  onRestored,
}: {
  base: string;
  t: T;
  lang: string;
  current: () => Cv | Letter;
  before?: () => Promise<unknown>;
  onRestored: (doc: Cv | Letter) => void;
}) {
  const [list, setList] = useState<V[] | null>(null),
    [msg, setMsg] = useState(''),
    [diff, setDiff] = useState<{ title: string; rows: Row[] } | null>(null);
  const [ask, confirmNode] = useConfirm(),
    toast = useToast();
  const load = useCallback(() => api<V[]>(`${base}/versions`).then(setList, () => setList([])), [base]);
  useEffect(() => {
    void load();
  }, [load]);
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="stack-sm">
      <form
        className="row"
        style={{ flexWrap: 'nowrap' }}
        onSubmit={async (e) => {
          e.preventDefault();
          await before?.();
          await api(`${base}/commit`, 'POST', { message: msg || t('versions.savedVersion') });
          setMsg('');
          await load();
          toast(t('versions.versionSaved'));
        }}
      >
        <input
          className="input grow"
          aria-label={t('versions.whatChanged')}
          placeholder={t('versions.whatChangedOptional')}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
        />
        <Button type="submit" icon={Save}>
          {t('versions.saveVersion')}
        </Button>
      </form>
      <p className="muted small">{t('versions.editsSaveAutomaticallyAVersionIs')}</p>
      <ol className="timeline">
        {(list ?? []).map((v, i) => (
          <li key={v.id}>
            <span className="ti" aria-hidden>
              <GitCommitHorizontal />
            </span>
            <div className="grow">
              <span>{v.message}</span>
              {i === 0 && (
                <>
                  {' '}
                  <Badge>{t('versions.latest')}</Badge>
                </>
              )}
              <div className="small muted">{fmt(v.at)}</div>
              <div className="row" style={{ gap: 4, marginTop: 4 }}>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={GitCompare}
                  onClick={async () => {
                    await before?.();
                    const old = await api<Cv | Letter>(`${base}/versions/${v.id}`);
                    setDiff({
                      title: `${v.message} → ${t('common.current')}`,
                      rows: compareDocs(old, current(), t),
                    });
                  }}
                >
                  {t('versions.compareWithCurrent')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={RotateCcw}
                  onClick={async () => {
                    if (
                      await ask({
                        title: t('versions.restoreThisVersion'),
                        body: t('versions.theCurrentStateIsSavedAs'),
                        ok: t('versions.restore'),
                        cancel: t('common.cancel'),
                      })
                    ) {
                      await before?.();
                      const r = await api<{ doc: Cv | Letter }>(`${base}/restore`, 'POST', { version: v.id });
                      onRestored(r.doc);
                      await load();
                      toast(t('versions.versionRestored'));
                    }
                  }}
                >
                  {t('versions.restore')}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <DiffDialog diff={diff} onClose={() => setDiff(null)} t={t} />
      {confirmNode}
    </div>
  );
}

export function DiffDialog({
  diff,
  onClose,
  t,
}: {
  diff: { title: string; rows: Row[] } | null;
  onClose: () => void;
  t: T;
}) {
  const [all, setAll] = useState(false);
  const rows = diff?.rows.filter((r) => all || r.status !== 'same') ?? [],
    n = diff?.rows.filter((r) => r.status !== 'same').length ?? 0;
  const tone = { changed: 'warning', added: 'success', removed: 'danger', same: '' } as const,
    lab = {
      changed: t('versions.changed'),
      added: t('versions.added'),
      removed: t('versions.removed'),
      same: t('versions.same'),
    };
  return (
    <Dialog
      wide
      open={!!diff}
      onClose={onClose}
      title={t('versions.compareVersions')}
      description={diff?.title}
    >
      <div className="row between">
        <span className="small muted">
          {n} {t('versions.differences')}
        </span>
        <label className="row small">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          {t('versions.alsoShowUnchanged')}
        </label>
      </div>
      {!rows.length ? (
        <p className="muted">{t('versions.theyAreIdentical')}</p>
      ) : (
        <div className="list" style={{ maxHeight: '60vh', overflow: 'auto' }}>
          {rows.map((r) => (
            <div key={r.key} className="stack-sm" style={{ gap: 4 }}>
              <div className="row">
                <Badge tone={tone[r.status]}>{lab[r.status]}</Badge>
                <span className="small muted">{r.label}</span>
              </div>
              {r.status === 'changed' ? (
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <p className="diff-old small" style={{ whiteSpace: 'pre-line' }}>
                    {r.a}
                  </p>
                  <p className="diff-new small" style={{ whiteSpace: 'pre-line' }}>
                    {r.b}
                  </p>
                </div>
              ) : (
                <p
                  className={`small ${r.status === 'removed' ? 'diff-old' : r.status === 'added' ? 'diff-new' : ''}`}
                  style={{ whiteSpace: 'pre-line' }}
                >
                  {r.a || r.b}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
