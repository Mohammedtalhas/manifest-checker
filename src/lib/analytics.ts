/**
 * Google Analytics 4, loaded only in production builds, with an ID configured, after the visitor accepts.
 * Never pass file names, file contents or raw error messages here.
 */
const GA_ID: string = import.meta.env.VITE_GA_ID ?? '';
// github.io projects share one origin, so the key carries the tool name.
const CONSENT_KEY = 'manifest-checker.analytics';

export type Consent = 'granted' | 'denied' | null;

export const analyticsEnabled = import.meta.env.PROD && /^G-[A-Z0-9]+$/.test(GA_ID);

interface Events {
  report_loaded: { source: 'file' | 'sample'; format: string };
  report_failed: { source: 'file' | 'sample' };
  theme_changed: { theme: 'light' | 'dark' };
  feedback_clicked: Record<string, never>;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

let started = false;

// gtag.js only recognises the `arguments` object, not a plain array.
function gtag(..._args: unknown[]) {
  (window.dataLayer ??= []).push(arguments);
}

export function readConsent(): Consent {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

export function saveConsent(consent: 'granted' | 'denied') {
  try {
    localStorage.setItem(CONSENT_KEY, consent);
  } catch {
    /* storage unavailable */
  }
}

export function startAnalytics() {
  if (!analyticsEnabled || started) return;
  started = true;
  // gtag reports the address bar, so drop anything after the path first.
  if (window.location.search || window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  gtag('js', new Date());
  gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(script);
}

export function track<K extends keyof Events>(name: K, params: Events[K]) {
  if (started) gtag('event', name, params);
}
