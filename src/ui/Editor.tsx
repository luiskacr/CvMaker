'use client';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  GitBranch,
  History,
  LayoutTemplate,
  Pencil,
  Plus,
  RotateCcw,
  ScanText,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Versions } from './Versions.tsx';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import type { Check as FileCheck } from '../lib/check.ts';
import { at, move } from '../lib/edit.ts';
import { orderFor } from '../lib/profile.ts';
import { cvCss, renderCv } from '../lib/render.ts';
import type { Cv, Suggestion } from '../lib/schema.ts';
import { TEMPLATES } from '../lib/templates.ts';
import { AiTask } from './AiTask.tsx';
import { api, type T } from './api.ts';
import { Badge, Button, Callout, Dialog, IconButton, Tabs, useConfirm } from './kit.tsx';
import { SaveState } from './shell.tsx';

const isBlock = (p: string) => /^s\.[^.]+\.text$/.test(p);
type Review = { suggestions: (Suggestion & { requirements?: string[] })[]; notes: string[] };
const atsLabel = (a: string, t: T) =>
  a === 'max'
    ? t('ATS: la más segura', 'ATS: safest')
    : a === 'high'
      ? t('ATS: recomendada', 'ATS: recommended')
      : t('ATS: con riesgo', 'ATS: risky');

export function Editor({
  base,
  initial,
  t,
  task,
  requirements,
  onSaved,
  onRebuild,
  rebuildLabel,
  versions,
  lang = 'es',
  onRestored,
}: {
  base: string;
  initial: Cv;
  t: T;
  task: 'cv' | 'tailor';
  requirements?: Map<string, string>;
  onSaved: (cv: Cv) => void;
  onRebuild?: () => void;
  rebuildLabel?: string;
  /** Documento de la biblioteca: muestra el historial de versiones. */ versions?: boolean;
  lang?: string;
  onRestored?: (cv: Cv) => void;
}) {
  const cv = useRef(structuredClone(initial)),
    undo = useRef<Cv[]>([]),
    sheet = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    focus = useRef('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined),
    dirty = useRef(false),
    queue = useRef<Promise<unknown>>(Promise.resolve());
  const [rev, setRev] = useState(0),
    [path, setPath] = useState(''),
    [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle'),
    [error, setError] = useState('');
  const [pdf, setPdf] = useState(''),
    [busy, setBusy] = useState(''),
    [out, setOut] = useState<{ file: string; checks: FileCheck[] } | null>(null);
  const [review, setReview] = useState<Review | null>(null),
    [panel, setPanel] = useState<'download' | 'review' | 'changes' | 'versions'>('download'),
    [ats, setAts] = useState<{ text: string; checks: { ok: boolean; es: string; en: string }[] } | null>(
      null,
    ),
    [gallery, setGallery] = useState(false),
    [zoom, setZoom] = useState(1);
  const [ask, confirmNode] = useConfirm();
  // El HTML solo se rehace en cambios de estructura; al escribir se conserva el cursor.
  const html = useMemo(() => ({ __html: renderCv(cv.current, true) }), [rev]);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (!dirty.current) return queue.current;
    dirty.current = false;
    const snap = structuredClone(cv.current);
    queue.current = queue.current
      .catch(() => {})
      .then(() => api(`${base}/cv`, 'PUT', snap))
      .then(
        () => {
          onSaved(snap);
          setStatus(dirty.current ? 'saving' : 'saved');
        },
        (e) => {
          dirty.current = true;
          setStatus('error');
          setError(e.message);
          throw e;
        },
      );
    return queue.current;
  }, [base, onSaved]);
  const touch = () => {
    dirty.current = true;
    setStatus('saving');
    setOut(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save().catch(() => {}), 600);
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    addEventListener('beforeunload', warn);
    return () => {
      removeEventListener('beforeunload', warn);
      save().catch(() => {});
    };
  }, [save]);
  useEffect(
    () => () => {
      if (pdf) URL.revokeObjectURL(pdf);
    },
    [pdf],
  );
  // La hoja se reduce para caber en el espacio disponible.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const fit = () => setZoom(Math.min(1, (el.clientWidth - 56) / (cv.current.paper === 'A4' ? 794 : 816)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, [pdf, rev]);
  useEffect(() => {
    if (!focus.current) return;
    const el = sheet.current?.querySelector<HTMLElement>(`[data-path="${focus.current}"]`);
    focus.current = '';
    if (el) {
      el.focus();
      getSelection()?.selectAllChildren(el);
      getSelection()?.collapseToEnd();
    }
  }, [rev]);

  const remember = () => {
    undo.current = [...undo.current.slice(-49), structuredClone(cv.current)];
  };
  const change = (f: (c: Cv) => Cv | void, next = '') => {
    remember();
    cv.current = f(cv.current) ?? cv.current;
    focus.current = next;
    setPdf('');
    setRev((r) => r + 1);
    touch();
  };
  const work = async (name: string, f: () => Promise<void>) => {
    setBusy(name);
    setError('');
    try {
      await save();
      await f();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy('');
  };

  const c = cv.current,
    parts = path.split('.'),
    ref = path ? at(c, path) : null,
    sec = c.sections.find((s) => s.id === parts[1]);
  const addAfter = () => {
    if (!sec || sec.kind === 'text') return;
    const n = `n-${crypto.randomUUID().slice(0, 8)}`;
    if (sec.kind === 'lines')
      return change(() => {
        const i = sec.lines.findIndex((x) => x.id === parts[3]);
        sec.lines.splice(i < 0 ? sec.lines.length : i + 1, 0, { id: n, label: '', text: '' });
      }, `s.${sec.id}.l.${n}.label`);
    const e = sec.entries.find((x) => x.id === parts[3]);
    if (!e)
      return change(() => {
        sec.entries.push({ id: n, org: '', role: '', location: '', dates: '', bullets: [] });
      }, `s.${sec.id}.e.${n}.role`);
    change(() => {
      const i = e.bullets.findIndex((x) => x.id === parts[5]);
      e.bullets.splice(i + 1, 0, { id: n, text: '', evidence: [e.id] });
    }, `s.${sec.id}.e.${e.id}.b.${n}`);
  };
  const drop = () => {
    if (ref?.list) {
      change(() => {
        ref.list!.splice(
          ref.list!.findIndex((x) => x.id === ref.id),
          1,
        );
      });
      setPath('');
    }
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !isBlock(path)) {
      e.preventDefault();
      if (parts[4] === 'b' || parts[2] === 'l') addAfter();
    }
    if (
      e.key === 'Backspace' &&
      (parts[4] === 'b' || parts[2] === 'l') &&
      !(e.target as HTMLElement).innerText.trim() &&
      (parts[4] === 'b' || !sec?.lines.some((l) => l.id === parts[3] && (l.label.trim() || l.text.trim())))
    ) {
      e.preventDefault();
      drop();
    }
  };
  const hold = (e: { preventDefault: () => void }) => e.preventDefault();
  const accept = (s: Review['suggestions'][number]) =>
    change((v) => {
      const r = at(v, s.path);
      if (!r) return;
      v.changes.push({
        path: s.path,
        before: r.get(),
        after: s.proposed,
        reason: s.reason,
        at: new Date().toISOString(),
      });
      r.set(s.proposed);
    });
  const drop1 = (s: Review['suggestions'][number]) =>
    setReview((r) => r && { ...r, suggestions: r.suggestions.filter((x) => x !== s) });
  const clean = review?.suggestions.filter((s) => !s.warnings.length) ?? [];
  const tpl = TEMPLATES.find((x) => x.id === c.template);

  return (
    <div className="editor">
      <div className="desk">
        <div className="toolbar" role="toolbar" aria-label={t('Herramientas del CV', 'CV tools')}>
          <Button size="sm" variant="ghost" icon={Pencil} aria-pressed={!pdf} onClick={() => setPdf('')}>
            {t('Editar', 'Edit')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={Eye}
            aria-pressed={!!pdf}
            loading={busy === 'preview'}
            onClick={() =>
              work('preview', async () =>
                setPdf(URL.createObjectURL(await api<Blob>(`${base}/preview`, 'POST', { cv: cv.current }))),
              )
            }
          >
            {t('Vista final', 'Final view')}
          </Button>
          <span className="div" />
          <Button size="sm" variant="ghost" icon={LayoutTemplate} onClick={() => setGallery(true)}>
            {tpl ? t(tpl.es, tpl.en) : t('Plantilla', 'Template')}
          </Button>
          <select
            className="input"
            aria-label={t('Papel', 'Paper')}
            value={c.paper}
            onChange={(e) => change((v) => ({ ...v, paper: e.target.value as Cv['paper'] }))}
          >
            <option value="Letter">{t('Carta', 'Letter')}</option>
            <option>A4</option>
          </select>
          <select
            className="input"
            aria-label={t('Tamaño del texto', 'Text size')}
            value={c.scale}
            onChange={(e) => change((v) => ({ ...v, scale: +e.target.value }))}
          >
            {[0.85, 0.9, 0.95, 1, 1.05, 1.1].map((x) => (
              <option key={x} value={x}>
                {Math.round(x * 100)}%
              </option>
            ))}
          </select>
          {!pdf && (
            <>
              <span className="div" />
              <IconButton
                size="sm"
                icon={Undo2}
                label={t('Deshacer', 'Undo')}
                disabled={!undo.current.length}
                onClick={() => {
                  cv.current = undo.current.pop()!;
                  setRev((r) => r + 1);
                  touch();
                }}
              />
              <IconButton
                size="sm"
                icon={Plus}
                label={t('Agregar debajo (Enter)', 'Add below (Enter)')}
                disabled={!sec || sec.kind === 'text'}
                onMouseDown={hold}
                onClick={addAfter}
              />
              <IconButton
                size="sm"
                icon={ArrowUp}
                label={t('Subir', 'Move up')}
                disabled={!ref?.list}
                onMouseDown={hold}
                onClick={() => change(() => move(ref!.list!, ref!.id!, -1), path)}
              />
              <IconButton
                size="sm"
                icon={ArrowDown}
                label={t('Bajar', 'Move down')}
                disabled={!ref?.list}
                onMouseDown={hold}
                onClick={() => change(() => move(ref!.list!, ref!.id!, 1), path)}
              />
              <IconButton
                size="sm"
                icon={Trash2}
                variant="danger"
                label={
                  parts.length === 3 && ref?.list
                    ? t('Quitar sección', 'Remove section')
                    : t('Quitar', 'Remove')
                }
                disabled={!ref?.list}
                onMouseDown={hold}
                onClick={drop}
              />
            </>
          )}
          <span className="grow" />
          <SaveState
            state={status}
            retry={() => {
              dirty.current = true;
              save().catch(() => {});
            }}
            t={t}
          />
        </div>
        {pdf ? (
          <iframe src={pdf} title={t('Vista final del PDF', 'Final PDF view')} />
        ) : (
          <div className="scroll" ref={scroll}>
            <style>{cvCss(c)}</style>
            <div
              ref={sheet}
              className="sheet"
              style={{
                width: c.paper === 'A4' ? '210mm' : '8.5in',
                minHeight: c.paper === 'A4' ? '297mm' : '11in',
                zoom,
              }}
              onFocus={(e) => {
                const p = (e.target as HTMLElement).dataset.path;
                if (p && p !== path) {
                  remember();
                  setPath(p);
                }
              }}
              onKeyDown={key}
              onInput={(e) => {
                const el = e.target as HTMLElement,
                  p = el.dataset.path ?? '',
                  v = el.innerText.replace(/\n$/, '');
                if (!v) el.textContent = '';
                at(cv.current, p)?.set(isBlock(p) ? v : v.replace(/\s*\n\s*/g, ' '));
                touch();
              }}
              dangerouslySetInnerHTML={html}
            />
          </div>
        )}
      </div>
      <aside className="panel" aria-label={t('Panel del CV', 'CV panel')}>
        <Tabs
          label={t('Panel', 'Panel')}
          value={panel}
          onChange={setPanel}
          items={[
            ['download', t('Descargar', 'Download'), Download],
            ['review', t('Revisar', 'Review'), Sparkles],
            [
              'changes',
              `${t('Cambios', 'Changes')}${c.changes.length ? ` (${c.changes.length})` : ''}`,
              History,
            ],
            ...(versions
              ? [
                  ['versions', t('Versiones', 'Versions'), GitBranch] as [
                    'versions',
                    string,
                    typeof GitBranch,
                  ],
                ]
              : []),
          ]}
        />
        <div className="pbody">
          {error && <Callout tone="danger" title={error} />}
          {panel === 'download' && (
            <>
              <div className="stack-sm">
                <h3>{t('Formato', 'Format')}</h3>
                <div className="row">
                  {(['pdf', 'docx', 'md'] as const).map((f) => (
                    <Button
                      key={f}
                      variant={f === 'pdf' ? 'primary' : 'secondary'}
                      loading={busy === f}
                      disabled={!!busy && busy !== f}
                      onClick={() =>
                        work(f, async () =>
                          setOut(await api(`${base}/export`, 'POST', { cv: cv.current, format: f })),
                        )
                      }
                    >
                      {{ pdf: 'PDF', docx: 'Word', md: 'Markdown' }[f]}
                    </Button>
                  ))}
                </div>
                <p className="muted small">
                  {t(
                    'PDF para enviar. Word si el portal lo pide. Markdown para formularios u otra IA.',
                    'PDF to send. Word if the portal asks. Markdown for forms or another AI.',
                  )}
                </p>
              </div>
              {out && (
                <div className="stack-sm">
                  <h3>{t('Comprobación del archivo', 'File check')}</h3>
                  <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 6 }}>
                    {out.checks.map((x) => (
                      <li key={x.es} className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                        <span
                          className={`st ${x.ok ? 'meets' : x.critical ? 'missing' : 'partial'}`}
                          aria-hidden
                        >
                          {x.ok ? <Check /> : null}
                        </span>
                        <span className="small">{t(x.es, x.en)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">
                    {t(
                      'Mide si el texto se puede extraer; no garantiza el resultado en cada ATS (sistema de selección).',
                      'Measures whether text can be extracted; it does not guarantee results in every ATS.',
                    )}
                  </p>
                  <div>
                    <a
                      className="btn primary"
                      href={`/api/people${base}/file/${encodeURIComponent(out.file)}`}
                      download
                    >
                      <Download aria-hidden />
                      {t('Guardar archivo', 'Save file')}
                    </a>
                  </div>
                </div>
              )}
              <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                <h3>{t('Prueba de lectura (ATS)', 'Reading test (ATS)')}</h3>
                <p className="muted small">
                  {t(
                    'Genera el PDF, extrae su texto y busca lo que un sistema de selección intenta reconocer: nombre, contacto, secciones, fechas y puestos.',
                    'Builds the PDF, extracts its text and looks for what an applicant tracking system tries to recognize: name, contact, sections, dates and positions.',
                  )}
                </p>
                <div>
                  <Button
                    icon={ScanText}
                    loading={busy === 'ats'}
                    disabled={!!busy && busy !== 'ats'}
                    onClick={() =>
                      work('ats', async () => setAts(await api(`${base}/ats`, 'POST', { cv: cv.current })))
                    }
                  >
                    {t('Probar lectura', 'Run reading test')}
                  </Button>
                </div>
                {ats && (
                  <>
                    <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 6 }}>
                      {ats.checks.map((x) => (
                        <li key={x.es} className="row" style={{ alignItems: 'start', flexWrap: 'nowrap' }}>
                          <span className={`st ${x.ok ? 'meets' : 'partial'}`} aria-hidden>
                            {x.ok ? <Check /> : null}
                          </span>
                          <span className="small">{t(x.es, x.en)}</span>
                        </li>
                      ))}
                    </ul>
                    <details>
                      <summary className="small" style={{ cursor: 'pointer' }}>
                        {t('Ver el texto tal como lo lee el sistema', 'See the text as the system reads it')}
                      </summary>
                      <pre
                        className="mono"
                        style={{
                          whiteSpace: 'pre-wrap',
                          maxHeight: 260,
                          overflow: 'auto',
                          background: 'var(--muted)',
                          padding: 10,
                          borderRadius: 8,
                        }}
                      >
                        {ats.text}
                      </pre>
                    </details>
                    <p className="muted small">
                      {t(
                        'Es una simulación propia; cada ATS lee distinto.',
                        'This is our own simulation; each ATS reads differently.',
                      )}
                    </p>
                  </>
                )}
              </div>
              {onRebuild && rebuildLabel && (
                <div className="stack-sm" style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={RotateCcw}
                    onClick={async () => {
                      if (
                        await ask({
                          title: rebuildLabel,
                          body: t(
                            'Se reemplazará este CV. Queda una copia en history.',
                            'This CV will be replaced. A copy stays in history.',
                          ),
                          ok: t('Reemplazar', 'Replace'),
                          cancel: t('Cancelar', 'Cancel'),
                        })
                      )
                        save().then(onRebuild, () => {});
                    }}
                  >
                    {rebuildLabel}
                  </Button>
                </div>
              )}
            </>
          )}
          {panel === 'review' && (
            <>
              <AiTask<Review>
                path={base}
                task={task}
                t={t}
                refine={!!review}
                icon={Sparkles}
                label={
                  task === 'tailor'
                    ? t('Adaptar a la vacante', 'Tailor to the job')
                    : t('Revisar CV', 'Review CV')
                }
                before={save}
                onResult={setReview}
              />
              {review && (
                <>
                  {review.notes.length > 0 && (
                    <Callout title={t('Observaciones', 'Notes')}>
                      <ul style={{ paddingLeft: 18 }}>
                        {review.notes.map((n) => (
                          <li key={n}>{n}</li>
                        ))}
                      </ul>
                    </Callout>
                  )}
                  {!review.suggestions.length ? (
                    <p className="muted">{t('No hay cambios pendientes.', 'No pending changes.')}</p>
                  ) : (
                    clean.length > 1 && (
                      <Button
                        icon={Check}
                        onClick={() => {
                          clean.forEach(accept);
                          setReview({
                            ...review,
                            suggestions: review.suggestions.filter((s) => s.warnings.length),
                          });
                        }}
                      >
                        {t(
                          `Aceptar las ${clean.length} sin advertencias`,
                          `Accept the ${clean.length} without warnings`,
                        )}
                      </Button>
                    )
                  )}
                  {review.suggestions.map((s, i) => (
                    <div className="card stack-sm" style={{ padding: 14 }} key={s.path + i}>
                      <p className="diff-old small">{s.original}</p>
                      <textarea
                        className="input"
                        style={{
                          background: 'var(--success-soft)',
                          borderColor: 'transparent',
                          minHeight: 38,
                        }}
                        aria-label={t('Texto propuesto', 'Proposed text')}
                        value={s.proposed}
                        onChange={(e) =>
                          setReview({
                            ...review,
                            suggestions: review.suggestions.map((x) =>
                              x === s ? { ...x, proposed: e.target.value } : x,
                            ),
                          })
                        }
                      />
                      <p className="small muted">{s.reason}</p>
                      {!!s.requirements?.length && requirements && (
                        <div className="chips">
                          {s.requirements.map(
                            (r) =>
                              requirements.get(r) && (
                                <Badge key={r} tone="primary">
                                  {requirements.get(r)}
                                </Badge>
                              ),
                          )}
                        </div>
                      )}
                      {s.warnings.map((w) => (
                        <Callout key={w} tone="warning" title={w} />
                      ))}
                      <div className="row">
                        <Button
                          size="sm"
                          variant="primary"
                          icon={Check}
                          disabled={!at(c, s.path)}
                          onClick={() => {
                            accept(s);
                            drop1(s);
                          }}
                        >
                          {t('Aceptar', 'Accept')}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => drop1(s)}>
                          {t('Descartar', 'Discard')}
                        </Button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
          {panel === 'versions' && (
            <Versions
              base={base}
              t={t}
              lang={lang}
              current={() => cv.current}
              before={save}
              onRestored={(doc) => onRestored?.(doc as Cv)}
            />
          )}
          {panel === 'changes' &&
            (c.changes.length ? (
              <div className="stack-sm">
                {[...c.changes].reverse().map((x, i) => {
                  const live = at(c, x.path)?.get() === x.after;
                  return (
                    <div className="card stack-sm" style={{ padding: 14 }} key={i}>
                      <p className="diff-old small">{x.before}</p>
                      <p className="small">{x.after}</p>
                      {x.reason && <p className="small muted">{x.reason}</p>}
                      {live && (
                        <div>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Undo2}
                            onClick={() =>
                              change((v) => {
                                at(v, x.path)?.set(x.before);
                                v.changes = v.changes.filter((y) => y.at !== x.at || y.path !== x.path);
                              })
                            }
                          >
                            {t('Revertir', 'Revert')}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="muted">
                {t('Aquí quedan los cambios de la IA que acepte.', 'AI changes you accept are listed here.')}
              </p>
            ))}
        </div>
      </aside>
      <Dialog
        wide
        open={gallery}
        onClose={() => setGallery(false)}
        title={t('Plantillas', 'Templates')}
        description={t(
          'Vista con su CV. Cambiar de plantilla también ordena las secciones.',
          'Preview with your CV. Changing template also reorders sections.',
        )}
      >
        <div className="gallery">
          {gallery &&
            TEMPLATES.map((x) => {
              const v = { ...orderFor(c, x.id), scale: 1 };
              return (
                <button
                  key={x.id}
                  className="tpl"
                  aria-pressed={c.template === x.id}
                  onClick={() => {
                    change((cur) => ({
                      ...orderFor(cur, x.id),
                      paper: x.id === 'europe' ? 'A4' : cur.paper,
                    }));
                    setGallery(false);
                  }}
                >
                  <div className="thumb" id={`tp-${x.id}`} aria-hidden>
                    <style>{cvCss(v, `#tp-${x.id}`)}</style>
                    <div dangerouslySetInnerHTML={{ __html: renderCv(v) }} />
                  </div>
                  <div>
                    <b>{t(x.es, x.en)}</b>
                    <p className="small muted">{t(x.useEs, x.useEn)}</p>
                  </div>
                  <Badge tone={x.ats === 'risk' ? 'danger' : 'success'}>{atsLabel(x.ats, t)}</Badge>
                </button>
              );
            })}
        </div>
      </Dialog>
      {confirmNode}
    </div>
  );
}
