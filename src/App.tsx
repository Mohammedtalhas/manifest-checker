import { useMemo, useRef, useState } from 'react';
import { Shell } from './components/Shell';
import { Card, Findings, Tabs, Tiles } from './components/ui';
import { compareManifests, findings, isExported, parseManifest, ParseError, permissionInfo, shortName, type Manifest } from './lib/manifest';
import { sampleAfter, sampleBefore } from './lib/sample';
import { track } from './lib/analytics';

interface Loaded {
  name: string;
  manifest: Manifest;
}

export default function App() {
  const [current, setCurrent] = useState<Loaded | null>(null);
  const [previous, setPrevious] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: File): Promise<Loaded | null> => {
    try {
      const manifest = parseManifest(await file.text());
      setError(null);
      track('report_loaded', { source: 'file', format: 'manifest' });
      return { name: file.name, manifest };
    } catch (e) {
      track('report_failed', { source: 'file' });
      setError(e instanceof ParseError ? e.message : `Could not read ${file.name}.`);
      return null;
    }
  };

  return (
    <Shell
      accept=".xml,text/xml,application/xml"
      meta={current?.name}
      error={error}
      onDismiss={() => setError(null)}
      onFiles={async ([file]) => {
        const next = await read(file);
        if (!next) return;
        setCurrent(next);
        setPrevious(null);
      }}
      onSample={() => {
        setCurrent({ name: 'Sample 2.4.0', manifest: parseManifest(sampleAfter) });
        setPrevious({ name: 'Sample 2.3.0', manifest: parseManifest(sampleBefore) });
        setError(null);
        track('report_loaded', { source: 'sample', format: 'manifest' });
      }}
      prompt="Drop an AndroidManifest.xml here"
      help={
        <>
          <h3>Which file to use</h3>
          <dl>
            <dt>Best: the merged manifest</dt>
            <dd>
              It includes what your libraries add. After a build, look under <code>build/intermediates/merged_manifests/</code>
            </dd>
            <dt>From an APK</dt>
            <dd>
              <code>apkanalyzer manifest print app.apk &gt; AndroidManifest.xml</code>
            </dd>
            <dt>Your source file</dt>
            <dd>Works too, but misses permissions and components added by libraries</dd>
          </dl>
        </>
      }
    >
      {current && (
        <Report
          current={current}
          previous={previous}
          onPrevious={async (f) => {
            const old = await read(f);
            if (old) setPrevious(old);
          }}
        />
      )}
    </Shell>
  );
}

function Report({ current, previous, onPrevious }: { current: Loaded; previous: Loaded | null; onPrevious: (f: File) => void }) {
  const m = current.manifest;
  const items = useMemo(() => findings(m), [m]);
  const exported = m.components.filter(isExported);
  const links = m.components.flatMap((c) => c.links.map((l) => ({ ...l, component: c.name })));
  return (
    <>
      <Tiles
        items={[
          { label: 'App', value: m.versionName || 'No version', note: m.pkg || 'No package name' },
          { label: 'Target SDK', value: m.targetSdk ?? 'Not set', note: `Minimum ${m.minSdk ?? 'not set'}` },
          { label: 'Permissions', value: m.permissions.length, note: `${m.permissions.filter((p) => permissionInfo(p).risk !== 'normal').length} sensitive` },
          { label: 'Reachable by other apps', value: exported.length, note: `of ${m.components.length} components` },
        ]}
      />
      <Compare current={current} previous={previous} onPrevious={onPrevious} />
      <Findings items={items} empty="No common problems found in this manifest." />
      <Permissions list={m.permissions} />
      <Components manifest={m} />
      {links.length > 0 && (
        <Card title="Links that open the app" note={`${links.length} patterns`}>
          <div className="table-wrap">
            <table className="data-table">
              <tbody>
                {links.map((l, i) => (
                  <tr key={i}>
                    <td className="wrap mono">{l.url}</td>
                    <td className="wrap">{shortName(l.component)}</td>
                    <td>{l.web ? (l.verified ? 'Verified web link' : 'Web link, not verified') : 'Custom scheme'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <p className="muted small footnote">This checks the manifest only. It does not replace a security review of the app.</p>
    </>
  );
}

function Compare({ current, previous, onPrevious }: { current: Loaded; previous: Loaded | null; onPrevious: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const changes = useMemo(() => (previous ? compareManifests(previous.manifest, current.manifest) : []), [previous, current]);
  return (
    <Card title="Changes since the last release" note={previous ? `Compared with ${previous.name}` : undefined}>
      {previous &&
        (changes.length ? (
          <ul className="findings">
            {changes.map((c, i) => (
              <li key={i}>
                <span className={c.risky ? 'sev sev-medium' : 'sev sev-low'}>
                  {c.risky ? '● ' : ''}
                  {c.kind === 'added' ? 'Added' : c.kind === 'removed' ? 'Removed' : 'Changed'}
                </span>
                <div>
                  <strong className="wrap">{c.what}</strong>
                  <p>{c.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-note">Nothing that this tool checks has changed.</p>
        ))}
      <div className="row">
        <button type="button" className="btn" onClick={() => input.current?.click()}>
          {previous ? 'Use another older manifest…' : 'Add an older manifest to compare…'}
        </button>
      </div>
      <input
        ref={input}
        type="file"
        accept=".xml,text/xml,application/xml"
        data-older
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onPrevious(f);
        }}
      />
    </Card>
  );
}

const RISK = { restricted: '● Restricted by Play', sensitive: '○ User must allow', normal: 'Normal' };

function Permissions({ list }: { list: string[] }) {
  const order = { restricted: 0, sensitive: 1, normal: 2 };
  const rows = [...list].sort((a, b) => order[permissionInfo(a).risk] - order[permissionInfo(b).risk]);
  return (
    <Card title="Permissions" note={`${list.length} requested`}>
      {rows.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <tbody>
              {rows.map((p) => {
                const info = permissionInfo(p);
                return (
                  <tr key={p}>
                    <td>
                      <div className="wrap strong">{shortName(p)}</div>
                      {!p.startsWith('android.permission.') && <div className="muted small wrap">{p}</div>}
                    </td>
                    <td className="wrap muted">{info.note}</td>
                    <td className={info.risk === 'restricted' ? 'sev sev-medium' : 'sev sev-low'}>{RISK[info.risk]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty-note">No permissions requested.</p>
      )}
    </Card>
  );
}

function Components({ manifest }: { manifest: Manifest }) {
  const [show, setShow] = useState<'exported' | 'all'>('exported');
  const rows = manifest.components.filter((c) => show === 'all' || isExported(c));
  return (
    <Card title="Components" note={`${rows.length} shown`}>
      <div className="toolbar">
        <Tabs label="Show components" value={show} onChange={setShow} options={[['exported', 'Reachable by other apps'], ['all', 'All']]} />
      </div>
      {rows.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={i}>
                  <td className="wrap">{c.name}</td>
                  <td>{c.kind}</td>
                  <td className="wrap">{!isExported(c) ? 'Private' : c.permission ? `Needs ${shortName(c.permission)}` : c.launcher ? 'Open (launcher)' : 'Open to any app'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty-note">None.</p>
      )}
    </Card>
  );
}
