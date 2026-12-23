'use client';
import { ArrowLeft, Check, Download, Eye, GitBranch, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DocMeta } from '../../lib/docs.ts';
import { letterCss, renderLetter, type Letter } from '../../lib/letter.ts';
import type { Cv } from '../../lib/schema.ts';
import { TEMPLATES } from '../../lib/templates.ts';
import { api, type T } from '../api.ts';
import { Editor } from '../Editor.tsx';
import { Badge, Button, Callout, Card, Field, Skeleton, Tabs, useAutosave } from '../kit.tsx';
import { SaveState, usePerson } from '../shell.tsx';
import { Versions } from '../Versions.tsx';

type Loaded = { id: string; meta: DocMeta; doc: Cv | Letter };
export function DocPage({ doc }: { doc: string }) {
  const { id, t, lang, patch } = usePerson(),
    router = useRouter();
  const [r, setR] = useState<Loaded | null>(null),
    [error, setError] = useState(''),
    [ver, setVer] = useState(0),
    [name, setName] = useState(''),
    [editing, setEditing] = useState(false);
  const base = `/${id}/docs/${doc}`;
  useEffect(() => {
    api<Loaded>(base).then(
      (x) => {
        setR(x);
        setName(x.meta.name);
      },
      (e) => setError(e.message),
    );
  }, [base]);
  const keep = useCallback(
    (cv: Cv) => {
      setR((x) => x && { ...x, doc: cv });
      if (doc === 'general') patch({ cv });
    },
    [doc, patch],
  );
  if (error)
    return (
      <div className="page">
        <Callout tone="danger" title={error} />
      </div>
    );
  if (!r)
    return (
      <div className="page">
        <Skeleton h={30} w={260} />
        <Skeleton h={300} />
      </div>
    );
  const branch = async () => {
    const n = await api<{ id: string }>(`/${id}/docs`, 'POST', {
      name: `${r.meta.name}_to_`,
      kind: r.meta.kind,
      from: doc,
    });
    router.push(`/p/${id}/cv/${n.id}`);
  };
  const header = (
    <div
      className="row"
      style={{ padding: '10px 16px', borderBottom: '1px solid var(--border)', background: 'var(--bg)' }}
    >
      <Link href={`/p/${id}/cv`} className="row small muted" style={{ gap: 4, textDecoration: 'none' }}>
        <ArrowLeft size={14} aria-hidden />
        {t('CV y cartas', 'CVs and letters')}
      </Link>
      <span className="muted">/</span>
      {editing ? (
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            await api(`${base}/meta`, 'PUT', { name });
            setR({ ...r, meta: { ...r.meta, name } });
            setEditing(false);
          }}
        >
          <input
            className="input"
            style={{ width: 260, minHeight: 30, padding: '3px 8px' }}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
          <Button size="sm" type="submit" icon={Check}>
            {t('Guardar', 'Save')}
          </Button>
        </form>
      ) : (
        <>
          <b>{r.meta.name}</b>
          <button
            className="btn ghost sm icon"
            aria-label={t('Renombrar', 'Rename')}
            title={t('Renombrar', 'Rename')}
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden />
          </button>
        </>
      )}
      {r.meta.parent && (
        <Link href={`/p/${id}/cv/${r.meta.parent}`} className="small">
          <GitBranch size={12} aria-hidden /> {t('rama de', 'branch of')} {r.meta.parent}
        </Link>
      )}
      {r.meta.job && (
        <Link href={`/p/${id}/jobs/${r.meta.job}`}>
          <Badge tone="primary">{t('Vacante', 'Job')}</Badge>
        </Link>
      )}
      <span className="grow" />
      <Button size="sm" icon={GitBranch} onClick={branch}>
        {t('Crear rama', 'Create branch')}
      </Button>
    </div>
  );
  if ((r.doc as Letter).kind === 'letter')
    return (
      <div className="page full" style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
        {header}
        <div style={{ flex: 1, minHeight: 0 }}>
          <LetterEditor
            key={ver}
            base={base}
            initial={r.doc as Letter}
            t={t}
            lang={lang}
            onRestored={(l) => {
              setR({ ...r, doc: l });
              setVer((v) => v + 1);
            }}
          />
        </div>
      </div>
    );
  return (
    <div className="page full" style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {header}
      <div style={{ flex: 1, minHeight: 0 }}>
        <Editor
          key={ver}
          base={base}
          initial={r.doc as Cv}
          t={t}
          lang={lang}
          task="cv"
          versions
          onSaved={keep}
          onRestored={(cv) => {
            keep(cv);
            setVer((v) => v + 1);
          }}
        />
      </div>
    </div>
  );
}

function LetterEditor({
  base,
  initial,
  t,
  lang,
  onRestored,
}: {
  base: string;
  initial: Letter;
  t: T;
  lang: string;
  onRestored: (l: Letter) => void;
}) {
  const [l, setL] = useState(initial),
    [tab, setTab] = useState<'download' | 'versions'>('download'),
    [busy, setBusy] = useState(''),
    [out, setOut] = useState<{ file: string; checks: { ok: boolean; es: string; en: string }[] } | null>(
      null,
    ),
    [error, setError] = useState('');
  const latest = useRef(l);
  latest.current = l;
  const save = useAutosave(l, (v) => api(`${base}/cv`, 'PUT', v));
  const f = (k: keyof Letter, label: string, area = false) => (
    <Field label={label}>
      {area ? (
        <textarea
          className="input"
          rows={14}
          style={{ maxHeight: 'none' }}
          value={String(l[k])}
          onChange={(e) => setL({ ...l, [k]: e.target.value })}
        />
      ) : (
        <input className="input" value={String(l[k])} onChange={(e) => setL({ ...l, [k]: e.target.value })} />
      )}
    </Field>
  );
  const flush = () => api(`${base}/cv`, 'PUT', latest.current);
  return (
    <div className="editor">
      <div className="desk">
        <div className="scroll">
          <style>{letterCss(l)}</style>
          <div
            className="sheet"
            style={{
              width: l.paper === 'A4' ? '210mm' : '8.5in',
              minHeight: l.paper === 'A4' ? '297mm' : '11in',
              padding: '0.9in',
              zoom: 0.8,
            }}
            dangerouslySetInnerHTML={{ __html: renderLetter(l) }}
          />
        </div>
      </div>
      <aside className="panel">
        <Tabs
          label={t('Panel', 'Panel')}
          value={tab}
          onChange={setTab}
          items={[
            ['download', t('Editar y descargar', 'Edit and download'), Download],
            ['versions', t('Versiones', 'Versions'), GitBranch],
          ]}
        />
        <div className="pbody">
          {tab === 'download' ? (
            <>
              <div className="row between">
                <h3>{t('Carta', 'Letter')}</h3>
                <SaveState {...save} t={t} />
              </div>
              {f('recipient', t('Destinatario', 'Recipient'))}
              {f('date', t('Fecha', 'Date'))}
              {f('subject', t('Asunto', 'Subject'))}
              {f(
                'body',
                t(
                  'Texto (párrafos separados por una línea en blanco)',
                  'Text (blank line between paragraphs)',
                ),
                true,
              )}
              {f('closing', t('Despedida', 'Closing'))}
              {f('signature', t('Firma', 'Signature'))}
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <Field label={t('Estilo', 'Style')}>
                  <select
                    className="input"
                    value={l.template}
                    onChange={(e) => setL({ ...l, template: e.target.value })}
                  >
                    {TEMPLATES.filter((x) => x.id !== 'columns').map((x) => (
                      <option key={x.id} value={x.id}>
                        {t(x.es, x.en)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t('Papel', 'Paper')}>
                  <select
                    className="input"
                    value={l.paper}
                    onChange={(e) => setL({ ...l, paper: e.target.value as 'A4' })}
                  >
                    <option value="Letter">{t('Carta', 'Letter')}</option>
                    <option>A4</option>
                  </select>
                </Field>
              </div>
              <div className="row">
                {(['pdf', 'docx', 'md'] as const).map((fmt) => (
                  <Button
                    key={fmt}
                    variant={fmt === 'pdf' ? 'primary' : 'secondary'}
                    loading={busy === fmt}
                    onClick={async () => {
                      setBusy(fmt);
                      setError('');
                      try {
                        await flush();
                        setOut(await api(`${base}/export`, 'POST', { cv: latest.current, format: fmt }));
                      } catch (e) {
                        setError((e as Error).message);
                      }
                      setBusy('');
                    }}
                  >
                    {{ pdf: 'PDF', docx: 'Word', md: 'Markdown' }[fmt]}
                  </Button>
                ))}
                <Button
                  variant="ghost"
                  icon={Eye}
                  onClick={async () => {
                    await flush();
                    const b = await api<Blob>(`${base}/preview`, 'POST', { cv: latest.current });
                    window.open(URL.createObjectURL(b));
                  }}
                >
                  {t('Ver PDF', 'View PDF')}
                </Button>
              </div>
              {error && <Callout tone="danger" title={error} />}
              {out && (
                <div className="stack-sm">
                  {out.checks.map((c) => (
                    <p
                      key={c.es}
                      className="small"
                      style={{ color: c.ok ? 'var(--success)' : 'var(--danger)' }}
                    >
                      {t(c.es, c.en)}
                    </p>
                  ))}
                  <a
                    className="btn primary"
                    href={`/api/people${base}/file/${encodeURIComponent(out.file)}`}
                    download
                  >
                    <Download aria-hidden />
                    {t('Guardar archivo', 'Save file')}
                  </a>
                </div>
              )}
            </>
          ) : (
            <Versions
              base={base}
              t={t}
              lang={lang}
              current={() => latest.current}
              before={flush}
              onRestored={(x) => onRestored(x as Letter)}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
