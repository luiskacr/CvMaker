'use client';
import { Mic, MicOff, Play, SkipForward, Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AnswerResult, Interview, InterviewResult, MockResult } from '../lib/schema.ts';
import { AiTask } from './AiTask.tsx';
import type { T } from './api.ts';
import { Badge, Button, Callout, Card, Field, Fold, Segmented } from './kit.tsx';

type Item = { question: string; answer: string; seconds: number };
type Speech = {
  start: () => void;
  stop: () => void;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  }) => void;
  onend: () => void;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
};
// En la app de escritorio el dictado del navegador no funciona (depende del servicio de Google de Chrome).
export const isDesktop = () =>
  typeof navigator !== 'undefined' && navigator.userAgent.includes('CvMakerDesktop');
const getRecognition = (): (new () => Speech) | null =>
  typeof window === 'undefined' || isDesktop()
    ? null
    : (((window as unknown as Record<string, unknown>).SpeechRecognition ??
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Speech) | null);

/** Simulacro configurable: texto o voz, y cuánta IA usar (al final, en cada respuesta o nada). */
export function Mock({
  base,
  prep,
  iv,
  setIv,
  language,
  t,
  lang,
}: {
  base: string;
  prep: InterviewResult;
  iv: Interview;
  setIv: (f: (x: Interview) => Interview) => void;
  language: 'es' | 'en';
  t: T;
  lang: string;
}) {
  const [mode, setMode] = useState<'text' | 'voice'>('text'),
    [ai, setAi] = useState<'end' | 'each' | 'none'>('end'),
    [count, setCount] = useState(5);
  const [run, setRun] = useState<{ items: Item[]; i: number } | null>(null),
    [answer, setAnswer] = useState(''),
    [secs, setSecs] = useState(0),
    [listening, setListening] = useState(false);
  const [each, setEach] = useState<AnswerResult | null>(null),
    [done, setDone] = useState<Item[] | null>(null);
  const rec = useRef<Speech | null>(null),
    voiceOk = !!getRecognition() && typeof speechSynthesis !== 'undefined';
  useEffect(() => {
    const m = localStorage.getItem('cvmaker.mock');
    if (m) {
      try {
        const c = JSON.parse(m);
        setMode(c.mode ?? 'text');
        setAi(c.ai ?? 'end');
        setCount(c.count ?? 5);
      } catch {
        /* nada */
      }
    }
  }, []);
  useEffect(() => {
    localStorage.setItem('cvmaker.mock', JSON.stringify({ mode, ai, count }));
  }, [mode, ai, count]);
  useEffect(() => {
    if (!run) return;
    setSecs(0);
    const h = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(h);
  }, [run?.i, run]);
  const speak = (q: string) => {
    if (mode !== 'voice') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(q);
    u.lang = language === 'es' ? 'es-CR' : 'en-US';
    speechSynthesis.speak(u);
  };
  const listen = () => {
    const R = getRecognition();
    if (!R) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new R();
    r.lang = language === 'es' ? 'es-CR' : 'en-US';
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      let txt = '';
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (e.results[i].isFinal) txt += e.results[i][0].transcript;
      if (txt) setAnswer((a) => `${a}${a ? ' ' : ''}${txt.trim()}`);
    };
    r.onend = () => setListening(false);
    rec.current = r;
    r.start();
    setListening(true);
  };
  const start = () => {
    const qs = [...prep.questions]
      .sort(() => Math.random() - 0.5)
      .slice(0, count)
      .map((q) => ({ question: q.question, answer: '', seconds: 0 }));
    setRun({ items: qs, i: 0 });
    setAnswer('');
    setEach(null);
    setDone(null);
    speak(qs[0].question);
  };
  const finish = (items: Item[]) => {
    rec.current?.stop();
    speechSynthesis?.cancel?.();
    setRun(null);
    setDone(items);
    setIv((x) => ({
      ...x,
      mocks: [{ at: new Date().toISOString(), mode, items, result: null }, ...x.mocks].slice(0, 20),
    }));
  };
  const next = () => {
    if (!run) return;
    rec.current?.stop();
    const items = run.items.map((x, j) => (j === run.i ? { ...x, answer: answer.trim(), seconds: secs } : x));
    if (run.i + 1 >= items.length) return finish(items);
    setRun({ items, i: run.i + 1 });
    setAnswer('');
    setEach(null);
    speak(items[run.i + 1].question);
  };
  const q = run?.items[run.i];
  return (
    <Card title={t('Simulacro de entrevista', 'Mock interview')}>
      {!run && (
        <>
          <p className="muted small">
            {t(
              'Usa las preguntas ya preparadas (sin costo de IA). Usted decide cuánta IA usar en la retroalimentación.',
              'Uses the questions already prepared (no AI cost). You decide how much AI to use for feedback.',
            )}
          </p>
          <div className="grid">
            <Field label={t('Modo', 'Mode')}>
              <Segmented
                label={t('Modo', 'Mode')}
                value={mode}
                onChange={setMode}
                items={[
                  ['text', t('Texto', 'Text')],
                  ['voice', t('Voz', 'Voice')],
                ]}
              />
            </Field>
            <Field label={t('Retroalimentación', 'Feedback')}>
              <select className="input" value={ai} onChange={(e) => setAi(e.target.value as 'end')}>
                <option value="end">
                  {t('Al final (1 consulta, recomendado)', 'At the end (1 request, recommended)')}
                </option>
                <option value="each">
                  {t('En cada respuesta (más consultas)', 'After each answer (more requests)')}
                </option>
                <option value="none">{t('Sin IA (solo practicar)', 'No AI (practice only)')}</option>
              </select>
            </Field>
            <Field label={t('Preguntas', 'Questions')}>
              <select className="input" value={count} onChange={(e) => setCount(+e.target.value)}>
                {[3, 5, 8, prep.questions.length]
                  .filter((n, i, a) => n <= prep.questions.length && a.indexOf(n) === i)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          {mode === 'voice' &&
            (voiceOk ? (
              <p className="small muted">
                {t(
                  'La pregunta se lee en voz alta y su respuesta se transcribe con el reconocimiento de voz del navegador (en Chrome lo procesa Google). Revise el texto antes de seguir.',
                  'The question is read aloud and your answer is transcribed by the browser speech recognition (in Chrome it is processed by Google). Check the text before moving on.',
                )}
              </p>
            ) : (
              <Callout
                tone="warning"
                title={
                  isDesktop()
                    ? t(
                        'En la app de escritorio no hay dictado por voz. Use Archivo → Abrir en el navegador y haga el simulacro en Chrome o Edge, o use el modo texto.',
                        'Voice dictation is not available in the desktop app. Use File → Open in browser and run the mock in Chrome or Edge, or use text mode.',
                      )
                    : t(
                        'Este navegador no tiene reconocimiento de voz. Use Chrome o Edge, o el modo texto.',
                        'This browser has no speech recognition. Use Chrome or Edge, or text mode.',
                      )
                }
              />
            ))}
          <div>
            <Button variant="primary" icon={Play} disabled={mode === 'voice' && !voiceOk} onClick={start}>
              {t('Empezar simulacro', 'Start mock interview')}
            </Button>
          </div>
        </>
      )}
      {run && q && (
        <div className="stack">
          <div className="row between">
            <Badge tone="primary">
              {t('Pregunta', 'Question')} {run.i + 1} / {run.items.length}
            </Badge>
            <span
              className={`small ${secs > 150 ? '' : 'muted'}`}
              style={secs > 150 ? { color: 'var(--warning)' } : undefined}
            >
              {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}{' '}
              {secs > 150 ? t('· intente cerrar', '· try to wrap up') : ''}
            </span>
          </div>
          <h2 style={{ fontSize: 20 }}>{q.question}</h2>
          {mode === 'voice' && (
            <div className="row">
              <Button icon={Volume2} variant="ghost" onClick={() => speak(q.question)}>
                {t('Repetir pregunta', 'Repeat question')}
              </Button>
              <Button
                icon={listening ? MicOff : Mic}
                variant={listening ? 'primary' : 'secondary'}
                onClick={listen}
              >
                {listening
                  ? t('Detener micrófono', 'Stop microphone')
                  : t('Responder hablando', 'Answer by voice')}
              </Button>
              {listening && (
                <span className="small" style={{ color: 'var(--danger)' }}>
                  ● {t('Escuchando…', 'Listening…')}
                </span>
              )}
            </div>
          )}
          <Field label={t('Su respuesta', 'Your answer')}>
            <textarea className="input" rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </Field>
          {ai === 'each' && answer.trim().length > 20 && !each && (
            <AiTask<AnswerResult>
              path={base}
              task="answer"
              t={t}
              variant="secondary"
              label={t('Retroalimentación de esta respuesta', 'Feedback on this answer')}
              body={() => ({ question: q.question, answer })}
              onResult={setEach}
            />
          )}
          {each && (
            <div className="card flat stack-sm" style={{ padding: 14 }}>
              {each.strengths.map((x) => (
                <p key={x} className="small">
                  ✓ {x}
                </p>
              ))}
              {each.improve.map((x) => (
                <p key={x} className="small">
                  → {x}
                </p>
              ))}
              {each.better && <p className="diff-new small">{each.better}</p>}
            </div>
          )}
          <div className="row">
            <Button variant="primary" icon={SkipForward} onClick={next}>
              {run.i + 1 >= run.items.length
                ? t('Terminar', 'Finish')
                : t('Siguiente pregunta', 'Next question')}
            </Button>
            <Button
              variant="ghost"
              icon={Square}
              onClick={() =>
                finish(
                  run.items
                    .map((x, j) => (j === run.i ? { ...x, answer: answer.trim(), seconds: secs } : x))
                    .filter((x) => x.answer),
                )
              }
            >
              {t('Terminar ahora', 'Finish now')}
            </Button>
          </div>
        </div>
      )}
      {done && (
        <div className="stack-sm">
          <Callout
            tone="success"
            title={t(
              `Simulacro terminado: ${done.filter((x) => x.answer).length} respuestas`,
              `Mock finished: ${done.filter((x) => x.answer).length} answers`,
            )}
          />
          {ai === 'end' && done.some((x) => x.answer) && (
            <AiTask<MockResult>
              path={base}
              task="mock"
              t={t}
              label={t('Evaluar el simulacro', 'Evaluate the mock')}
              body={() => ({ items: done })}
              onResult={(r) =>
                setIv((x) => ({ ...x, mocks: x.mocks.map((m, i) => (i === 0 ? { ...m, result: r } : m)) }))
              }
            />
          )}
        </div>
      )}
      {iv.mocks.map((m, k) => (
        <Fold
          key={`${m.at}${m.result ? '-r' : ''}`}
          open={k === 0 && !!m.result && !run}
          summary={
            <span className="grow">
              {t('Simulacro', 'Mock')} ·{' '}
              {new Date(m.at).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}{' '}
              <span className="muted small">
                · {m.items.filter((x) => x.answer).length} {t('respuestas', 'answers')}
                {m.mode === 'voice' ? ` · ${t('voz', 'voice')}` : ''}
              </span>
            </span>
          }
        >
          {m.result && (
            <>
              <p style={{ whiteSpace: 'pre-line' }}>{m.result.overall}</p>
              {!!m.result.focus.length && (
                <Callout tone="info" title={t('Practique esto', 'Practice this')}>
                  <ul style={{ paddingLeft: 18 }}>
                    {m.result.focus.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </Callout>
              )}
            </>
          )}
          <div className="list">
            {m.items
              .filter((x) => x.answer)
              .map((x, i) => {
                const r =
                  m.result?.perQuestion.find((p) => p.question === x.question) ?? m.result?.perQuestion[i];
                return (
                  <div key={i} className="stack-sm" style={{ gap: 4 }}>
                    <b className="small">{x.question}</b>
                    <span className="small muted">
                      {x.seconds}s · {x.answer}
                    </span>
                    {r && (
                      <>
                        {r.good && <span className="small">✓ {r.good}</span>}
                        {r.improve && <span className="small">→ {r.improve}</span>}
                        {r.better && <p className="diff-new small">{r.better}</p>}
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </Fold>
      ))}
    </Card>
  );
}
