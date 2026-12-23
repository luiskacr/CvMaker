'use client';
import { FileText, GitBranch, GitCompare, Mail, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { compareDocs, type Row } from '../../lib/compare.ts';
import type { DocEntry } from '../../lib/docs.ts';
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
import { fmtDate, usePerson } from '../shell.tsx';
import { DiffDialog } from '../Versions.tsx';

type New = { open: boolean; name: string; kind: 'cv' | 'letter'; from: string; language: string };
/** Biblioteca de CVs y cartas: versiones y ramas al estilo git. */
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
          aria-label={`${t('Elegir para comparar', 'Select to compare')} ${x.name}`}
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
        <Badge>{x.kind === 'letter' ? t('Carta', 'Letter') : 'CV'}</Badge>
        {x.language && <Badge>{x.language.toUpperCase()}</Badge>}
        {x.job && <Badge tone="primary">{t('Vacante', 'Job')}</Badge>}
        <span className="small muted" style={{ whiteSpace: 'nowrap' }}>
          {x.versions} {t('versiones', 'versions')} · {fmtDate(x.updated || x.created, lang)}
        </span>
        <IconButton
          size="sm"
          icon={GitBranch}
          label={t('Crear rama', 'Create branch')}
          onClick={() => branch(x)}
        />
        <IconButton
          size="sm"
          icon={Trash2}
          variant="danger"
          label={t('Eliminar', 'Delete')}
          onClick={async () => {
            if (
              await ask({
                title: t('Eliminar documento', 'Delete document'),
                body: t(
                  `"${x.name}" va a la papelera (carpeta trash) con su historial.`,
                  `"${x.name}" goes to the trash folder with its history.`,
                ),
                ok: t('Eliminar', 'Delete'),
                cancel: t('Cancelar', 'Cancel'),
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
      <PageHeader
        title={t('CV y cartas', 'CVs and letters')}
        description={t(
          'Sus versiones de CV (por idioma, rol o empresa) y sus cartas, con historial como git.',
          'Your CV versions (by language, role or company) and letters, with git-like history.',
        )}
      >
        {pick.length === 2 && (
          <Button
            icon={GitCompare}
            disabled={!same}
            title={same ? '' : t('Elija dos del mismo tipo', 'Pick two of the same kind')}
            onClick={async () => {
              const [a, b] = await Promise.all(
                pick.map((p) => api<{ doc: never; meta: { name: string } }>(`/${id}/docs/${p}`)),
              );
              setDiff({ title: `${a.meta.name} → ${b.meta.name}`, rows: compareDocs(a.doc, b.doc) });
            }}
          >
            {t('Comparar los 2 elegidos', 'Compare the 2 selected')}
          </Button>
        )}
        <Button
          variant="primary"
          icon={Plus}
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
          {t('Nuevo documento', 'New document')}
        </Button>
      </PageHeader>
      {error && <Callout tone="danger" title={error} />}
      {docs === null ? (
        <Skeleton h={120} />
      ) : !docs.length ? (
        <Empty
          icon={FileText}
          title={t('Cree su primer CV', 'Create your first CV')}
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
              {t('Crear CV desde el perfil', 'Create CV from profile')}
            </Button>
          }
        >
          {t(
            'Después puede crear ramas: en inglés, para líder técnico, para arquitecto, o para una empresa concreta.',
            'Then you can create branches: in English, for tech lead, for architect, or for a specific company.',
          )}
        </Empty>
      ) : (
        <div className="card stack-sm">
          {byParent('').map((x) => row(x, 0))}
          <p className="muted small">
            {t(
              'Elija dos con la casilla para compararlos. Cada rama guarda de dónde salió.',
              'Tick two to compare them. Each branch remembers where it came from.',
            )}
          </p>
        </div>
      )}
      <Dialog
        open={nw.open}
        onClose={() => setNw({ ...nw, open: false })}
        title={
          nw.from !== 'profile' && docs?.some((x) => x.id === nw.from)
            ? t('Crear rama', 'Create branch')
            : t('Nuevo documento', 'New document')
        }
        footer={
          <>
            <Button onClick={() => setNw({ ...nw, open: false })}>{t('Cancelar', 'Cancel')}</Button>
            <Button variant="primary" disabled={!nw.name.trim()} onClick={create}>
              {t('Crear', 'Create')}
            </Button>
          </>
        }
      >
        <Field
          label={t('Nombre', 'Name')}
          hint={t(
            'Ej.: General_EN, Lider_Tecnico, Arquitecto_to_IBM',
            'E.g.: General_EN, Tech_Lead, Architect_to_IBM',
          )}
        >
          <input
            className="input"
            autoFocus
            value={nw.name}
            onChange={(e) => setNw({ ...nw, name: e.target.value })}
          />
        </Field>
        <div className="grid">
          <Field label={t('Tipo', 'Type')}>
            <select
              className="input"
              value={nw.kind}
              onChange={(e) => setNw({ ...nw, kind: e.target.value as 'cv', from: 'profile' })}
            >
              <option value="cv">CV</option>
              <option value="letter">{t('Carta de presentación', 'Cover letter')}</option>
            </select>
          </Field>
          <Field label={t('Partir de', 'Start from')}>
            <select
              className="input"
              value={nw.from}
              onChange={(e) => setNw({ ...nw, from: e.target.value })}
            >
              <option value="profile">{t('Mi perfil (desde cero)', 'My profile (from scratch)')}</option>
              {(docs ?? [])
                .filter((x) => x.kind === nw.kind)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {t('Rama de', 'Branch of')} {x.name}
                  </option>
                ))}
            </select>
          </Field>
          {nw.from === 'profile' && (
            <Field label={t('Idioma', 'Language')}>
              <select
                className="input"
                value={nw.language}
                onChange={(e) => setNw({ ...nw, language: e.target.value })}
              >
                <option value="es">Español</option>
                <option value="en">English</option>
              </select>
            </Field>
          )}
        </div>
        {nw.from !== 'profile' && (
          <p className="small muted">
            {t(
              'La rama empieza como copia del original y tiene su propio historial. Para traducirla, use Revisar con IA en el editor.',
              'The branch starts as a copy and has its own history. To translate it, use AI review in the editor.',
            )}
          </p>
        )}
      </Dialog>
      <DiffDialog diff={diff} onClose={() => setDiff(null)} t={t} />
      {confirmNode}
    </div>
  );
}
