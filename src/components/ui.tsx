import { useState, type ReactNode } from 'react';

export type Severity = 'high' | 'medium' | 'low';
export interface Finding {
  severity: Severity;
  title: string;
  detail: string;
}

const ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
const LABEL: Record<Severity, string> = { high: '▲ High', medium: '● Medium', low: '○ Note' };

export function Findings({ items, empty }: { items: Finding[]; empty: string }) {
  const [limit, setLimit] = useState(12);
  const sorted = [...items].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return (
    <Card title="What to look at" note={`${items.length} found`}>
      {items.length ? (
        <ul className="findings">
          {sorted.slice(0, limit).map((f, i) => (
            <li key={i}>
              <span className={`sev sev-${f.severity}`}>{LABEL[f.severity]}</span>
              <div>
                <strong className="wrap">{f.title}</strong>
                <p>{f.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-note">{empty}</p>
      )}
      <More shown={limit} total={items.length} onMore={() => setLimit(limit + 50)} />
    </Card>
  );
}

export function Card({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        {note && <span className="muted small">{note}</span>}
      </div>
      {children}
    </section>
  );
}

export function Tiles({ items }: { items: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <div className="tiles">
      {items.map((t) => (
        <div key={t.label} className="card">
          <div className="muted small">{t.label}</div>
          <div className="tile-value">{t.value}</div>
          {t.note && <div className="muted small">{t.note}</div>}
        </div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function More({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (shown >= total) return null;
  return (
    <button type="button" className="btn btn-ghost show-more" onClick={onMore}>
      Show more ({(total - shown).toLocaleString()} remaining)
    </button>
  );
}
