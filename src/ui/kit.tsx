'use client';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Copy,
  HelpCircle,
  Info,
  Loader2,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

type Btn = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  icon?: LucideIcon;
  loading?: boolean;
};
export function Button({
  variant = 'secondary',
  size = 'md',
  icon: I,
  loading,
  children,
  className = '',
  disabled,
  ...p
}: Btn) {
  return (
    <button
      type={p.type ?? 'button'}
      className={`btn ${variant} ${size === 'sm' ? 'sm' : ''} ${className}`}
      disabled={disabled || loading}
      {...p}
    >
      {loading ? <Loader2 className="spin" aria-hidden /> : I && <I aria-hidden />}
      {children}
    </button>
  );
}
export function IconButton({
  icon: I,
  label,
  variant = 'ghost',
  size = 'md',
  ...p
}: Omit<Btn, 'children'> & { icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`btn icon ${variant} ${size === 'sm' ? 'sm' : ''}`}
      {...p}
    >
      <I aria-hidden />
    </button>
  );
}
export function Card({
  title,
  action,
  children,
  className = '',
  tour,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Target for the guided tour and the manual's "Show me" (data-tour). */
  tour?: string;
}) {
  return (
    <section className={`card ${className}`} data-tour={tour}>
      {(title || action) && (
        <div className="head">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      <div className="stack">{children}</div>
    </section>
  );
}
export function PageHeader({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="ph">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </header>
  );
}
/** Label linked by id, so the field's accessible name does not include a select's options. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  const id = useId(),
    hid = `${id}-h`;
  const control =
    isValidElement(children) && ['input', 'select', 'textarea'].includes(children.type as string)
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          id,
          'aria-describedby': hint || error ? hid : undefined,
          'aria-invalid': error ? true : undefined,
        })
      : children;
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {control}
      {(hint || error) && (
        <span id={hid} className="stack-sm" style={{ gap: 2 }}>
          {hint && <span className="hint">{hint}</span>}
          {error && (
            <span className="err">
              <CircleAlert size={14} aria-hidden />
              {error}
            </span>
          )}
        </span>
      )}
    </div>
  );
}
const TONE: Record<string, LucideIcon> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: XCircle,
};
export function Callout({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  title?: ReactNode;
  children?: ReactNode;
}) {
  const I = TONE[tone];
  return (
    <div className={`callout ${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <I aria-hidden />
      <div className="stack-sm" style={{ gap: 2 }}>
        {title && <b>{title}</b>}
        {children}
      </div>
    </div>
  );
}
export function Badge({
  tone = '',
  icon: I,
  children,
}: {
  tone?: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className={`badge ${tone}`}>
      {I && <I aria-hidden />}
      {children}
    </span>
  );
}
export function Empty({
  icon: I,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="ico">
        <I aria-hidden />
      </div>
      <h2>{title}</h2>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
export function Tabs<K extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: K;
  onChange: (k: K) => void;
  items: [K, string, LucideIcon?][];
  label: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {items.map(([k, l, I]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}>
          {I && <I aria-hidden />}
          {l}
        </button>
      ))}
    </div>
  );
}
export function Segmented<K extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: K;
  onChange: (k: K) => void;
  items: [K, string, LucideIcon?][];
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([k, l, I]) => (
        <button type="button" key={k} aria-pressed={value === k} onClick={() => onChange(k)}>
          {I && <I aria-hidden />}
          {l}
        </button>
      ))}
    </div>
  );
}
/** Collapsible: "open" only sets the initial state; afterwards the person opens or closes it (it never closes while typing). */
export function Fold({
  summary,
  children,
  open,
}: {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
}) {
  const [initial] = useState(!!open);
  return (
    <details className="fold" open={initial}>
      <summary>
        <ChevronRight className="chev" aria-hidden />
        {summary}
      </summary>
      <div className="body">{children}</div>
    </details>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="dlg-t"
    >
      {open && (
        <>
          <div className="dh">
            <div>
              <h2 id="dlg-t">{title}</h2>
              {description && (
                <p className="muted small" style={{ marginTop: 4 }}>
                  {description}
                </p>
              )}
            </div>
            <IconButton icon={X} label="Cerrar / Close" size="sm" onClick={onClose} />
          </div>
          <div className="db">{children}</div>
          {footer && <div className="df">{footer}</div>}
        </>
      )}
    </dialog>
  );
}
/** Confirmation dialog that replaces window.confirm(). */
export function useConfirm() {
  const [s, set] = useState<{
    title: string;
    body: string;
    ok: string;
    cancel: string;
    resolve: (v: boolean) => void;
  } | null>(null);
  const ask = useCallback(
    (o: { title: string; body: string; ok: string; cancel: string }) =>
      new Promise<boolean>((resolve) => set({ ...o, resolve })),
    [],
  );
  const done = (v: boolean) => {
    s?.resolve(v);
    set(null);
  };
  const node = (
    <Dialog
      open={!!s}
      onClose={() => done(false)}
      title={s?.title ?? ''}
      footer={
        <>
          <Button onClick={() => done(false)}>{s?.cancel}</Button>
          <Button variant="primary" className="danger-solid" onClick={() => done(true)}>
            {s?.ok}
          </Button>
        </>
      }
    >
      <p>{s?.body}</p>
    </Dialog>
  );
  return [ask, node] as const;
}

type Toast = { id: number; text: string; tone: 'ok' | 'danger' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export function Toasts({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-2), { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), tone === 'danger' ? 7000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {list.map((x) => (
          <div key={x.id} className={`toast ${x.tone}`}>
            {x.tone === 'ok' ? <Check aria-hidden /> : <CircleAlert aria-hidden />}
            {x.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function CopyButton({
  text,
  label,
  done,
  size = 'sm',
}: {
  text: string;
  label: string;
  done: string;
  size?: 'sm' | 'md';
}) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      size={size}
      icon={ok ? Check : Copy}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setOk(true);
        setTimeout(() => setOk(false), 1500);
      }}
    >
      {ok ? done : label}
    </Button>
  );
}
export function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="meter" role="img" aria-label={label}>
      <div style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}
export const STATUS = { meets: Check, partial: HelpCircle, missing: X, unknown: HelpCircle } as const;
export function StatusIcon({ status, label }: { status: keyof typeof STATUS; label: string }) {
  const I =
    status === 'partial'
      ? () => <span style={{ color: '#fff', fontWeight: 700, fontSize: 11 }}>½</span>
      : STATUS[status];
  return (
    <span className={`st ${status}`} role="img" aria-label={label} title={label}>
      <I aria-hidden />
    </span>
  );
}
/** A total split into states: thin bar plus a legend with numbers. */
export function SplitBar({
  parts,
  label,
}: {
  parts: { key: string; label: string; value: number; color: string }[];
  label: string;
}) {
  const shown = parts.filter((p) => p.value > 0),
    total = shown.reduce((a, p) => a + p.value, 0);
  const alt = `${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`;
  return (
    <figure className="stack-sm" style={{ gap: 8 }}>
      <div className="split" role="img" aria-label={alt}>
        {total ? (
          shown.map((p) => <span key={p.key} style={{ flex: p.value, background: p.color }} />)
        ) : (
          <span style={{ flex: 1, background: 'var(--muted-2)' }} />
        )}
      </div>
      <figcaption className="legend">
        {parts.map((p) => (
          <span key={p.key}>
            <i style={{ background: p.color }} aria-hidden />
            {p.label} <b>{p.value}</b>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
export function Skeleton({ h = 16, w = '100%' }: { h?: number; w?: number | string }) {
  return <div className="skeleton" style={{ height: h, width: w }} />;
}
/** Saves automatically about 600 ms after the last change. */
export function useAutosave<V>(value: V, save: (v: V) => Promise<unknown>, enabled = true) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const first = useRef(true),
    latest = useRef(value),
    pending = useRef(false),
    saver = useRef(save);
  saver.current = save;
  latest.current = value;
  const flush = useCallback(async () => {
    if (!pending.current) return;
    pending.current = false;
    setState('saving');
    try {
      await saver.current(latest.current);
      setState(pending.current ? 'saving' : 'saved');
    } catch {
      pending.current = true;
      setState('error');
    }
  }, []);
  useEffect(() => {
    if (first.current || !enabled) {
      first.current = false;
      return;
    }
    pending.current = true;
    setState('saving');
    const h = setTimeout(flush, 600);
    return () => clearTimeout(h);
  }, [value, enabled, flush]);
  useEffect(() => {
    const w = (e: BeforeUnloadEvent) => {
      if (pending.current) e.preventDefault();
    };
    addEventListener('beforeunload', w);
    return () => {
      removeEventListener('beforeunload', w);
      void flush();
    };
  }, [flush]);
  return {
    state,
    retry: () => {
      pending.current = true;
      void flush();
    },
  };
}
