'use client';
/**
 * Updates: a notice when there is a new version (checked at most once a day, only against GitHub), and the
 * Settings card with what changed and, in the desktop app, "Download and install" (verified and installed by
 * the app itself, see desktop/updater.mjs). The web version links to the release.
 */
import { Download, ExternalLink, RefreshCw, RotateCw, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { UpdateInfo } from '../core/updates.ts';
import { APP_VERSION, isBeta } from '../core/version.ts';
import { apiRoot } from './api.ts';
import { Button, Callout, Card, Meter } from './kit.tsx';
import { fmtDate } from './format.ts';
import { usePerson } from './shell.tsx';

const LAST = 'cvmaker.updates.last';
const AUTO = 'cvmaker.updates.auto';
const DISMISSED = 'cvmaker.updates.dismissed';
const DAY = 864e5;
const EVENT = 'cvmaker-update';

type Progress = { received: number; total: number };
type DesktopUpdates = {
  download: () => Promise<{ ready?: boolean; manual?: boolean; version: string }>;
  install: () => Promise<void>;
  onProgress: (fn: (p: Progress) => void) => () => void;
};
const desktopUpdates = (): DesktopUpdates | null =>
  (window as unknown as { cvmaker?: { updates?: DesktopUpdates } }).cvmaker?.updates ?? null;

const readLast = (): { at: number; info: UpdateInfo } | null => {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? 'null');
  } catch {
    return null;
  }
};

/** The last known update information, refreshed once a day when automatic checks are on. */
export function useUpdate() {
  const [info, setInfo] = useState<UpdateInfo | null>(null),
    [auto, setAutoState] = useState(true),
    [checking, setChecking] = useState(false),
    [error, setError] = useState('');
  const check = useCallback(async (force = false) => {
    setChecking(true);
    setError('');
    try {
      const next = await apiRoot<UpdateInfo>(`/update${force ? '?force=1' : ''}`);
      localStorage.setItem(LAST, JSON.stringify({ at: Date.now(), info: next }));
      setInfo(next);
      dispatchEvent(new Event(EVENT));
    } catch (e) {
      setError((e as Error).message);
    }
    setChecking(false);
  }, []);
  useEffect(() => {
    const sync = () => setInfo(readLast()?.info ?? null);
    const on = localStorage.getItem(AUTO) !== 'off';
    setAutoState(on);
    const last = readLast();
    setInfo(last?.info ?? null);
    if (on && (!last || Date.now() - last.at > DAY)) void check();
    addEventListener(EVENT, sync);
    return () => removeEventListener(EVENT, sync);
  }, [check]);
  const setAuto = (on: boolean) => {
    localStorage.setItem(AUTO, on ? 'on' : 'off');
    setAutoState(on);
  };
  return { info, auto, setAuto, check, checking, error };
}

/** A small notice at the top of the app when a new version is out (until dismissed for that version). */
export function UpdateBanner() {
  const { id, t } = usePerson();
  const { info } = useUpdate();
  const [dismissed, setDismissed] = useState<string | null>('');
  useEffect(() => setDismissed(localStorage.getItem(DISMISSED)), []);
  if (!info?.available || dismissed === info.latest || dismissed === '') return null;
  return (
    <div className="update-banner" role="status">
      <Sparkles aria-hidden />
      <span className="grow">{t('updates.bannerText', { version: info.latest })}</span>
      <Link className="btn sm secondary" href={`/p/${id}/settings#updates`}>
        {t('updates.seeWhatsNew')}
      </Link>
      <button
        type="button"
        className="btn icon ghost sm"
        aria-label={t('updates.dismiss')}
        title={t('updates.dismiss')}
        onClick={() => {
          localStorage.setItem(DISMISSED, info.latest);
          setDismissed(info.latest);
        }}
      >
        <X aria-hidden />
      </button>
    </div>
  );
}

/** Settings: the running version, what changed in the new one, and download and install. */
export function UpdatesCard() {
  const { t, lang } = usePerson();
  const { info, auto, setAuto, check, checking, error } = useUpdate();
  const [desk, setDesk] = useState<DesktopUpdates | null>(null),
    [progress, setProgress] = useState<Progress | null>(null),
    [ready, setReady] = useState(''),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  useEffect(() => setDesk(desktopUpdates()), []);
  const download = async () => {
    if (!desk) return;
    setBusy(true);
    setFailure('');
    const stop = desk.onProgress(setProgress);
    try {
      const r = await desk.download();
      if (r.ready) setReady(r.version);
    } catch (e) {
      setFailure(
        t('updates.downloadFailed', { detail: String((e as Error).message).replace(/^.*Error: /, '') }),
      );
    }
    stop();
    setBusy(false);
  };
  return (
    <section id="updates">
      <Card title={t('updates.title')}>
        <div className="row between">
          <span>
            {t('updates.currentVersion')} <b>{info?.current ?? APP_VERSION}</b>
          </span>
          <Button size="sm" variant="ghost" icon={RefreshCw} loading={checking} onClick={() => check(true)}>
            {t('updates.checkNow')}
          </Button>
        </div>
        {isBeta(info?.current ?? APP_VERSION) && (
          <Callout tone="warning" title={t('updates.betaTitle')}>
            {t('updates.betaBody')}
          </Callout>
        )}
        {error && <Callout tone="warning" title={error} />}
        {info && !info.available && !error && <p className="small muted">{t('updates.upToDate')}</p>}
        {info?.available && (
          <div className="stack-sm update-card">
            <b>
              {t('updates.newVersion', { version: info.latest })}
              {info.publishedAt && (
                <span className="small muted"> · {fmtDate(info.publishedAt.slice(0, 10), lang)}</span>
              )}
            </b>
            {info.highlights.length > 0 ? (
              <>
                <span className="small muted">{t('updates.whatsNew')}</span>
                <ul className="update-notes">
                  {info.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </>
            ) : null}
            {desk ? (
              ready ? (
                <div className="row">
                  <Button variant="primary" icon={RotateCw} onClick={() => desk.install()}>
                    {t('updates.installAndRestart')}
                  </Button>
                  <span className="small muted">{t('updates.installHint')}</span>
                </div>
              ) : (
                <div className="stack-sm">
                  <div>
                    <Button variant="primary" icon={Download} loading={busy} onClick={download}>
                      {t('updates.downloadAndInstall')}
                    </Button>
                  </div>
                  {busy && progress && progress.total > 0 && (
                    <Meter
                      value={progress.received}
                      max={progress.total}
                      label={`${Math.round((progress.received / progress.total) * 100)}%`}
                    />
                  )}
                  <span className="small muted">{t('updates.verified')}</span>
                </div>
              )
            ) : (
              <p className="small muted">{t('updates.webHint')}</p>
            )}
            <a className="small" href={info.url} target="_blank" rel="noreferrer">
              <ExternalLink size={12} aria-hidden /> {t('updates.seeOnGithub')}
            </a>
            {failure && <Callout tone="danger" title={failure} />}
          </div>
        )}
        <label className="check">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          <span>
            {t('updates.auto')}
            <span className="small muted block">{t('updates.autoHint')}</span>
          </span>
        </label>
      </Card>
    </section>
  );
}
