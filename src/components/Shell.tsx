import { useEffect, useRef, useState, type ReactNode } from 'react';
import { analyticsEnabled, readConsent, saveConsent, startAnalytics, track, type Consent } from '../lib/analytics';
import { ConsentBanner } from './ConsentBanner';
import { ThemeToggle } from './ThemeToggle';

const THEME_KEY = 'manifest-checker.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const FEEDBACK = `mailto:talha5189s@gmail.com?subject=${encodeURIComponent('Android Manifest Checker feedback')}`;

type Theme = 'system' | 'light' | 'dark';

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

interface Props {
  accept: string;
  multiple?: boolean;
  /** Shown beside the title once something is loaded. */
  meta?: string;
  error: string | null;
  onDismiss: () => void;
  onFiles: (files: File[]) => void;
  onSample: () => void;
  /** Empty-state heading and instructions, shown until `children` is given. */
  prompt: string;
  help: ReactNode;
  children?: ReactNode;
}

/** Page frame shared by every view: top bar, theme, drag and drop, errors, consent and footer. */
export function Shell(p: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);
  const [consent, setConsent] = useState<Consent>(readConsent);
  const [showConsent, setShowConsent] = useState(consent === null);
  const [dragging, setDragging] = useState(false);
  const onFiles = useRef(p.onFiles);
  onFiles.current = p.onFiles;

  useEffect(() => {
    const el = document.documentElement;
    if (theme === 'system') delete el.dataset.theme;
    else el.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  // Follow the OS theme until the user picks one.
  useEffect(() => {
    const mq = window.matchMedia(DARK_QUERY);
    const update = () => setSystemDark(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (consent === 'granted') startAnalytics();
  }, [consent]);

  // Whole window is a drop target.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) onFiles.current(files);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const dark = theme === 'system' ? systemDark : theme === 'dark';
  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    setTheme(next);
    track('theme_changed', { theme: next });
  };
  const chooseConsent = (choice: 'granted' | 'denied') => {
    setShowConsent(false);
    saveConsent(choice);
    // A running tracker can't be unloaded, so withdrawing consent needs a fresh page.
    if (consent === 'granted' && choice === 'denied') window.location.reload();
    else setConsent(choice);
  };
  const pick = () => input.current?.click();

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1>Android Manifest Checker</h1>
          {p.meta && <span className="muted file-meta">{p.meta}</span>}
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={pick}>
            Open file…
          </button>
          <button type="button" className="btn" onClick={p.onSample}>
            Sample
          </button>
          <ThemeToggle dark={dark} onToggle={toggleTheme} />
        </div>
        <input
          ref={input}
          type="file"
          accept={p.accept}
          multiple={p.multiple}
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length) p.onFiles(files);
          }}
        />
      </header>

      {p.error && (
        <div className="error" role="alert">
          <strong>Couldn't load file.</strong> {p.error}
          <button type="button" className="btn btn-ghost" onClick={p.onDismiss}>
            Dismiss
          </button>
        </div>
      )}

      {p.children ? (
        <main className="dashboard">{p.children}</main>
      ) : (
        <main className="empty">
          <div className="dropzone">
            <h2>{p.prompt}</h2>
            <p className="muted">It is read in your browser and never uploaded.</p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={pick}>
                Choose file…
              </button>
              <button type="button" className="btn" onClick={p.onSample}>
                Load sample
              </button>
            </div>
          </div>
          <div className="howto">{p.help}</div>
        </main>
      )}

      <footer className="footer muted small">
        <span>Your files stay in this browser.</span>
        <a href={FEEDBACK} onClick={() => track('feedback_clicked', {})}>
          Send feedback
        </a>
        {analyticsEnabled && (
          <button type="button" className="link-btn" onClick={() => setShowConsent(true)}>
            Analytics settings
          </button>
        )}
      </footer>

      {analyticsEnabled && showConsent && <ConsentBanner onChoose={chooseConsent} />}
      {dragging && (
        <div className="drop-overlay">
          <div>Drop to open</div>
        </div>
      )}
    </div>
  );
}
