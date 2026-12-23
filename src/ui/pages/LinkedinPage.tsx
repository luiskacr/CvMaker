'use client';
import { Check, ExternalLink, IdCard, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AiTask } from '../AiTask.tsx';
import { api } from '../api.ts';
import { Badge, Button, Callout, Card, CopyButton, Field, Meter } from '../kit.tsx';
import { usePerson, type Linkedin as L } from '../shell.tsx';
import { sourceName, say } from '../format.ts';

/** Improve LinkedIn: with a copy of the current profile to compare, or from the master profile only. */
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
      <Card title={t('linkedinPage.howItWorks')}>
        <ol className="steps">
          <li>
            <div className="stack-sm">
              <b>{t('linkedinPage.chooseYourLinkedinCopyOptional')}</b>
              <p className="muted small">{t('linkedinPage.ifYouChooseOneAiCompares')}</p>
              <div className="row" style={{ alignItems: 'end' }}>
                <div style={{ minWidth: 300 }}>
                  <Field label={t('linkedinPage.linkedinCopy')}>
                    <select className="input" value={source} onChange={(e) => setSource(e.target.value)}>
                      <option value="">{t('linkedinPage.noneUseOnlyMyProfile')}</option>
                      {d.sources.map((s) => (
                        <option key={s} value={s}>
                          {sourceName(s, t, lang)}
                          {s === d.linkedinSource ? ` · ${t('linkedinPage.looksLikeLinkedin')}` : ''}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Link className="btn ghost sm" href={`/p/${id}/profile`}>
                  <Upload aria-hidden />
                  {t('linkedinPage.importAnotherCopy')}
                </Link>
              </div>
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('linkedinPage.requestSuggestions')}</b>
              <AiTask<L>
                path={`/${id}`}
                task="linkedin"
                t={t}
                refine={!!r}
                icon={IdCard}
                variant={r ? 'secondary' : 'primary'}
                label={r ? t('common.reviewAgain') : t('linkedinPage.improveMyLinkedin')}
                body={() => ({ source })}
                onResult={(linkedin) => patch({ linkedin })}
              />
            </div>
          </li>
          <li>
            <div className="stack-sm">
              <b>{t('linkedinPage.copyEachTextIntoLinkedinAnd')}</b>
              <div>
                <a
                  className="btn secondary sm"
                  href="https://www.linkedin.com/in/me/"
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink aria-hidden />
                  {t('linkedinPage.openMyLinkedin')}
                </a>
              </div>
            </div>
          </li>
        </ol>
      </Card>
      {r && (
        <>
          <Card
            title={t('common.yourProgress')}
            action={
              <span className="muted small">
                {count} {t('common.of')} {total}
              </span>
            }
          >
            <Meter value={count} max={total} label={`${count} / ${total}`} />
          </Card>
          {!!r.differences.length && (
            <Callout tone="warning" title={t('linkedinPage.yourLinkedinDoesNotMatchYour')}>
              <ul style={{ paddingLeft: 18 }}>
                {r.differences.map((x, i) => (
                  <li key={i}>
                    <b>{x.field}:</b> LinkedIn “{x.linkedin}” · {t('common.profile')} “{x.profile}”.{' '}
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
                        {t('linkedinPage.done')}
                      </Badge>
                    )}
                  </span>
                }
                action={
                  <div className="row">
                    <CopyButton text={s.proposed} label={t('common.copy')} done={t('common.copied')} />
                    <Button
                      size="sm"
                      variant={ok ? 'ghost' : 'secondary'}
                      icon={Check}
                      onClick={() => toggle(s.section)}
                    >
                      {ok ? t('linkedinPage.undo') : t('linkedinPage.iChangedIt')}
                    </Button>
                  </div>
                }
              >
                {s.original && (
                  <div className="stack-sm" style={{ gap: 4 }}>
                    <span className="small muted">{t('common.today')}</span>
                    <p className="diff-old" style={{ whiteSpace: 'pre-line' }}>
                      {s.original}
                    </p>
                  </div>
                )}
                <div className="stack-sm" style={{ gap: 4 }}>
                  <span className="small muted">{t('linkedinPage.suggestion')}</span>
                  <p className="diff-new" style={{ whiteSpace: 'pre-line' }}>
                    {s.proposed}
                  </p>
                </div>
                <p className="muted small">
                  {s.reason} · {s.proposed.length} {t('common.characters')}
                </p>
                {s.warnings.map((w) => (
                  <Callout key={JSON.stringify(w)} tone="warning" title={say(t, w)} />
                ))}
              </Card>
            );
          })}
          {!!r.checklist.length && (
            <Card title={t('linkedinPage.otherProfileSettings')}>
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
