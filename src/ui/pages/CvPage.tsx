'use client';
import { languageInfo, LANGUAGES } from '../../core/i18n.ts';
import { FileText, GitBranch, GitCompare, Mail, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { compareDocs, type Row } from '../../core/compare.ts';
import type { DocEntry } from '../../core/schema.ts';
import { api } from '../api.ts';
import {
  Badge,
  Button,
  Callout,
  Dialog,
  Empty,
  Field,
  IconButton,
  PageHeader,
  Skeleton,
  useConfirm,
} from '../kit.tsx';
import { usePerson } from '../shell.tsx';
import { fmtDate } from '../format.ts';
import { DiffDialog } from '../Versions.tsx';

type New = { open: boolean; name: string; kind: 'cv' | 'letter'; from: string; language: string };
/** Library of CVs and letters: git-like versions and branches. */
export function CvPage() {
  const { id, d, t, lang } = usePerson(),
    router = useRouter(),
    [ask, confirmNode] = useConfirm();
  const [docs, setDocs] = useState<DocEntry[] | null>(null),
    [error, setError] = useState(''),
    [pick, setPick] = useState<string[]>([]),
    [diff, setDiff] = useState<{ title: string; rows: Row[] } | null>(null);
  const [nw, setNw] = useState<New>({
    open: false,
    name: '',
    kind: 'cv',
    from: 'profile',
    language: d.config.cvLanguage,
  });
  const load = useCallback(
    () => api<DocEntry[]>(`/${id}/docs`).then(setDocs, (e) => setError(e.message)),
    [id],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const create = async () => {
    try {
      const r = await api<{ id: string }>(`/${id}/docs`, 'POST', nw);
      router.push(`/p/${id}/cv/${r.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const branch = (x: DocEntry) =>
    setNw({ open: true, name: `${x.name}_to_`, kind: x.kind, from: x.id, language: x.language });
  const byParent = (p: string) =>
    (docs ?? []).filter(
      (x) => x.parent === p || (p === '' && x.parent && !docs!.some((y) => y.id === x.parent)),
    );
  const row = (x: DocEntry, depth: number): React.ReactNode => (
    <div key={x.id}>
      <div className="row" style={{ paddingLeft: depth * 22, flexWrap: 'nowrap' }}>
        <input
          type="checkbox"
          aria-label={`${t('cvPage.selectToCompare')} ${x.name}`}
          checked={pick.includes(x.id)}
          onChange={(e) =>
            setPick(e.target.checked ? [...pick, x.id].slice(-2) : pick.filter((y) => y !== x.id))
          }
        />
        {depth > 0 ? (
          <GitBranch size={15} className="muted" aria-hidden />
        ) : x.kind === 'letter' ? (
          <Mail size={15} className="muted" aria-hidden />
        ) : (
          <FileText size={15} className="muted" aria-hidden />
        )}
        <Link href={`/p/${id}/cv/${x.id}`} className="grow" style={{ fontWeight: 500, color: 'inherit' }}>
          {x.name}
        </Link>
        <Badge>{x.kind === 'letter' ? t('common.letter') : 'CV'}</Badge>
        {x.language && <Badge>{x.language.toUpperCase()}</Badge>}
        {x.job && <Badge tone="primary">{t('common.job')}</Badge>}
        <span className="small muted" style={{ whiteSpace: 'nowrap' }}>
          {x.versions} {t('cvPage.versions')} · {fmtDate(x.updated || x.created, lang)}
        </span>
        <IconButton size="sm" icon={GitBranch} label={t('common.createBranch')} onClick={() => branch(x)} />
        <IconButton
          size="sm"
          icon={Trash2}
          variant="danger"
          label={t('common.delete')}
          onClick={async () => {
            if (
              await ask({
                title: t('cvPage.deleteDocument'),
                body: t('cvPage.goesToTheTrashFolderWith', { name: x.name }),
                ok: t('common.delete'),
                cancel: t('common.cancel'),
              })
            ) {
              await api(`/${id}/docs/${x.id}`, 'DELETE');
              void load();
            }
          }}
        />
      </div>
      {byParent(x.id)
        .filter((c) => c.parent === x.id)
        .map((c) => row(c, depth + 1))}
    </div>
  );
  const same =
    pick.length === 2 &&
    docs?.find((x) => x.id === pick[0])?.kind === docs?.find((x) => x.id === pick[1])?.kind;
  return (
    <div className="page">
      <PageHeader title={t('common.cvsAndLetters')} description={t('cvPage.yourCvVersionsByLanguageRole')}>
        {pick.length === 2 && (
          <Button
            icon={GitCompare}
            disabled={!same}
            title={same ? '' : t('cvPage.pickTwoOfTheSameKind')}
            onClick={async () => {
              const [a, b] = await Promise.all(
                pick.map((p) => api<{ doc: never; meta: { name: string } }>(`/${id}/docs/${p}`)),
              );
              setDiff({ title: `${a.meta.name} → ${b.meta.name}`, rows: compareDocs(a.doc, b.doc, t) });
            }}
          >
            {t('cvPage.compareThe2Selected')}
          </Button>
        )}
        <Button
          variant="primary"
          icon={Plus}
          data-tour="cv-new"
          onClick={() =>
            setNw({
              open: true,
              name: '',
              kind: 'cv',
              from: docs?.some((x) => x.id === 'general') ? 'general' : 'profile',
              language: d.config.cvLanguage,
            })
          }
        >
          {t('cvPage.newDocument')}
        </Button>
      </PageHeader>
      {error && <Callout tone="danger" title={error} />}
      {docs === null ? (
        <Skeleton h={120} />
      ) : !docs.length ? (
        <Empty
          icon={FileText}
          title={t('cvPage.createYourFirstCv')}
          action={
            <Button
              variant="primary"
              icon={Plus}
              disabled={!d.profile.contact.name}
              onClick={() =>
                setNw({
                  open: true,
                  name: 'General',
                  kind: 'cv',
                  from: 'profile',
                  language: d.config.cvLanguage,
                })
              }
            >
              {t('cvPage.createCvFromProfile')}
            </Button>
          }
        >
          {d.profile.contact.name ? (
            t('cvPage.thenYouCanCreateBranchesIn')
          ) : (
            <>
              {t('cvPage.needProfileFirst')} <Link href={`/p/${id}/profile`}>{t('cvPage.goToProfile')}</Link>
            </>
          )}
        </Empty>
      ) : (
        <div className="card stack-sm">
          {byParent('').map((x) => row(x, 0))}
          <p className="muted small">{t('cvPage.tickTwoToCompareThemEach')}</p>
        </div>
      )}
      <Dialog
        open={nw.open}
        onClose={() => setNw({ ...nw, open: false })}
        title={
          nw.from !== 'profile' && docs?.some((x) => x.id === nw.from)
            ? t('common.createBranch')
            : t('cvPage.newDocument')
        }
        footer={
          <>
            <Button onClick={() => setNw({ ...nw, open: false })}>{t('common.cancel')}</Button>
            <Button variant="primary" disabled={!nw.name.trim()} onClick={create}>
              {t('cvPage.create')}
            </Button>
          </>
        }
      >
        <Field label={t('common.name')} hint={t('cvPage.eGGeneralEnTechLead')}>
          <input
            className="input"
            autoFocus
            value={nw.name}
            onChange={(e) => setNw({ ...nw, name: e.target.value })}
          />
        </Field>
        <div className="grid">
          <Field label={t('common.type')}>
            <select
              className="input"
              value={nw.kind}
              onChange={(e) => setNw({ ...nw, kind: e.target.value as 'cv', from: 'profile' })}
            >
              <option value="cv">CV</option>
              <option value="letter">{t('common.coverLetter')}</option>
            </select>
          </Field>
          <Field label={t('common.startFrom')}>
            <select
              className="input"
              value={nw.from}
              onChange={(e) => setNw({ ...nw, from: e.target.value })}
            >
              <option value="profile">{t('cvPage.myProfileFromScratch')}</option>
              {(docs ?? [])
                .filter((x) => x.kind === nw.kind)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {t('cvPage.branchOf')} {x.name}
                  </option>
                ))}
            </select>
          </Field>
          {nw.from === 'profile' && (
            <Field label={t('common.language')}>
              <select
                className="input"
                value={nw.language}
                onChange={(e) => setNw({ ...nw, language: e.target.value })}
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {languageInfo(l).name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {nw.from !== 'profile' && <p className="small muted">{t('cvPage.theBranchStartsAsACopy')}</p>}
      </Dialog>
      <DiffDialog diff={diff} onClose={() => setDiff(null)} t={t} />
      {confirmNode}
    </div>
  );
}
