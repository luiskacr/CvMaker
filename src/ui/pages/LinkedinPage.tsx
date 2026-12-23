'use client';
import { Check, ExternalLink, IdCard, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AiTask } from '../AiTask.tsx';
import { api } from '../api.ts';
import { Badge, Button, Callout, Card, CopyButton, Field, Meter } from '../kit.tsx';
import { sourceName, usePerson, type Linkedin as L } from '../shell.tsx';

/** Mejorar LinkedIn: con una copia del perfil actual para comparar, o solo con el perfil maestro. */
export function LinkedinTab() {
  const { id, d, patch, t, lang } = usePerson(),
    r = d.linkedin;
  const [source, setSource] = useState(d.linkedinSource);
  const done = new Set(r?.done ?? []);
  const toggle = async (k: string) => {
    const next = done.has(k) ? [...done].filter((x) => x !== k) : [...done, k];
    patch({ linkedin: r && { ...r, done: next } });
    await api(`/${id}/linkedin-done`, 'PUT', { done: next });
  };
  const total = (r?.suggestions.length ?? 0) + (r?.checklist.length ?? 0),
    count = r
      ? r.suggestions.filter((s) => done.has(s.section)).length +
        r.checklist.filter((c) => done.has(c)).length
      : 0;
  return (
    <>
      <Card title={t('Cómo funciona', 'How it works')}>
        <ol className="steps">
          <li>
            <div className="stack-sm">
              <b>{t('Elija la copia de su LinkedIn (opcional)', 'Choose your LinkedIn copy (optional)')}</b>
              <p className="muted small">
                {t(
                  'Si la elige, la IA compara lo que tiene hoy con su perfil. Si no, propone los textos desde su perfil.',
                  'If you choose one, AI compares what you have today with your profile. If not, it proposes texts from your profile.',
                )}
              </p>
              <div className="row" style={{ alignItems: 'end' }}>
                <div style={{ minWidth: 300 }}>
                  <Field label={t('Copia de LinkedIn', 'LinkedIn copy')}>
                    <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
                      <option value="">
                        {t('Ninguna: usar solo mi perfil', 'None: use only my profile')}
                      </option>
                      {d.sources.map((s) => (
                        <option key={s} value={s}>
                          {sourceName(s, t, lang)}
                          {s === d.linkedinSource ? ` · ${t('parece LinkedIn', 'looks like LinkedIn')}` : ''}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Link className="btn ghost sm" href={`/p/${id}/profile`}>
                  <Upload aria-hidden />
                  {t('Importar otra copia', 'Import another copy')}
                </Link>
              </div>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('Pida las sugerencias', 'Request suggestions')}</b>
              <AiTask<L>
                path={`/${id}`}
                task="linkedin"
                t={t}
                refine={!!r}
                icon={IdCard}
                variant={r ? 'secondary' : 'primary'}
                label={
                  r ? t('Revisar de nuevo', 'Review again') : t('Mejorar mi LinkedIn', 'Improve my LinkedIn')
                }
                body={() => ({ source })}
                onResult={(linkedin) => patch({ linkedin })}
              />
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>
                {t(
                  'Copie cada texto en LinkedIn y márquelo',
                  'Copy each text into LinkedIn and check it off',
                )}
              </b>
              <div>
                <a
                  className="btn secondary sm"
                  href="https://www.linkedin.com/in/me/"
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink aria-hidden />
                  {t('Abrir mi LinkedIn', 'Open my LinkedIn')}
                </a>
              </div>
            </div>
          </li>
        </ol>
      </Card>
      {r && (
        <>
          <Card
            title={t('Su avance', 'Your progress')}
            action={
              <span className="muted small">
                {count} {t('de', 'of')} {total}
              </span>
            }
          >
            <Meter value={count} max={total} label={`${count} / ${total}`} />
          </Card>
          {!!r.differences.length && (
            <Callout
              tone="warning"
              title={t('Su LinkedIn no coincide con su perfil', 'Your LinkedIn does not match your profile')}
            >
              <ul style={{ paddingLeft: 18 }}>
                {r.differences.map((x, i) => (
                  <li key={i}>
                    <b>{x.field}:</b> LinkedIn “{x.linkedin}” · {t('Perfil', 'Profile')} “{x.profile}”.{' '}
                    {x.advice}
                  </li>
                ))}
              </ul>
            </Callout>
          )}
          {r.suggestions.map((s, i) => {
            const ok = done.has(s.section);
            return (
              <Card
                key={i}
                title={
                  <span className="row">
                    {s.section}
                    {ok && (
                      <Badge tone="success" icon={Check}>
                        {t('Hecho', 'Done')}
                      </Badge>
                    )}
                  </span>
                }
                action={
                  <div className="row">
                    <CopyButton text={s.proposed} label={t('Copiar', 'Copy')} done={t('Copiado', 'Copied')} />
                    <Button
                      size="sm"
                      variant={ok ? 'ghost' : 'secondary'}
                      icon={Check}
                      onClick={() => toggle(s.section)}
                    >
                      {ok ? t('Desmarcar', 'Undo') : t('Ya lo cambié', 'I changed it')}
                    </Button>
                  </div>
                }
              >
                {s.original && (
                  <div className="stack-sm" style={{ gap: 4 }}>
                    <span className="small muted">{t('Hoy', 'Today')}</span>
                    <p className="diff-old" style={{ whiteSpace: 'pre-line' }}>
                      {s.original}
                    </p>
                  </div>
                )}
                <div className="stack-sm" style={{ gap: 4 }}>
                  <span className="small muted">{t('Propuesta', 'Suggestion')}</span>
                  <p className="diff-new" style={{ whiteSpace: 'pre-line' }}>
                    {s.proposed}
                  </p>
                </div>
                <p className="muted small">
                  {s.reason} · {s.proposed.length} {t('caracteres', 'characters')}
                </p>
                {s.warnings.map((w) => (
                  <Callout key={w} tone="warning" title={w} />
                ))}
              </Card>
            );
          })}
          {!!r.checklist.length && (
            <Card title={t('Otros ajustes del perfil', 'Other profile settings')}>
              <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 8 }}>
                {r.checklist.map((c) => (
                  <li key={c}>
                    <label
                      className="row"
                      style={{ flexWrap: 'nowrap', alignItems: 'start', cursor: 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        checked={done.has(c)}
                        onChange={() => toggle(c)}
                        style={{ marginTop: 3 }}
                      />
                      <span
                        style={
                          done.has(c)
                            ? { textDecoration: 'line-through', color: 'var(--fg-muted)' }
                            : undefined
                        }
                      >
                        {c}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </>
  );
}
