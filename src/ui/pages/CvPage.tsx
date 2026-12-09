'use client';
import { FileText } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import type { Cv } from '../../lib/schema.ts';
import { api } from '../api.ts';
import { Editor } from '../Editor.tsx';
import { Button, Callout, Empty, Field } from '../kit.tsx';
import { usePerson } from '../shell.tsx';

export function CvPage() {
  const { id, d, patch, t } = usePerson();
  const [lang, setLang] = useState(d.config.cvLanguage), [ver, setVer] = useState(0), [error, setError] = useState('');
  const create = async (language: string) => { try { patch(await api(`/${id}/cv-create`, 'POST', { language })); setVer((v) => v + 1); } catch (e) { setError((e as Error).message); } };
  const keep = useCallback((cv: Cv) => patch({ cv }), [patch]);
  if (d.cv) return <div className="page full" style={{ height: '100vh' }}><Editor key={ver} base={`/${id}`} initial={d.cv} t={t} task="cv" onSaved={keep} onRebuild={() => create(d.cv!.language)} rebuildLabel={t('Rehacer desde el perfil', 'Rebuild from profile')} /></div>;
  return <div className="page">
    <Empty icon={FileText} title={t('Cree su CV general', 'Create your general CV')} action={d.profile.contact.name ? <div className="row" style={{ alignItems: 'end' }}><Field label={t('Idioma', 'Language')}><select className="input" value={lang} onChange={(e) => setLang(e.target.value as 'es')}><option value="es">Español</option><option value="en">English</option></select></Field><Button variant="primary" onClick={() => create(lang)}>{t('Crear CV', 'Create CV')}</Button></div>
      : <Link className="btn primary" href={`/p/${id}/profile`}>{t('Completar perfil', 'Complete profile')}</Link>}>
      {t('Se arma con su perfil. Después lo edita directo en la hoja y elige entre 10 plantillas.', 'It is built from your profile. Then you edit it on the page and choose from 10 templates.')}</Empty>
    {error && <Callout tone="danger" title={error} />}
  </div>;
}
