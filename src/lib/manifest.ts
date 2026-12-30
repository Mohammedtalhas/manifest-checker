import type { Finding } from '../components/ui';

export class ParseError extends Error {}

const NS = 'http://schemas.android.com/apk/res/android';

export interface Component {
  kind: 'activity' | 'activity-alias' | 'service' | 'receiver' | 'provider';
  name: string;
  /** Null when android:exported is not set. */
  exported: boolean | null;
  permission: string;
  hasFilter: boolean;
  launcher: boolean;
  links: { url: string; web: boolean; verified: boolean }[];
}

export interface Manifest {
  pkg: string;
  versionName: string;
  versionCode: string;
  minSdk: number | null;
  targetSdk: number | null;
  debuggable: boolean;
  /** Null when android:allowBackup is not set, which Android treats as true. */
  allowBackup: boolean | null;
  cleartext: boolean | null;
  networkConfig: boolean;
  permissions: string[];
  components: Component[];
}

const KINDS = ['activity', 'activity-alias', 'service', 'receiver', 'provider'] as const;

export function parseManifest(xml: string): Manifest {
  if (xml.startsWith('\u0003\u0000') || xml.includes('\u0000'))
    throw new ParseError('This is a compiled manifest taken straight from an APK. Export a readable one from Android Studio (Build → Analyze APK) or apkanalyzer.');
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, '').trim(), 'application/xml');
  if (doc.querySelector('parsererror')) throw new ParseError('This file is not valid XML.');
  const root = doc.documentElement;
  if (root.nodeName !== 'manifest') throw new ParseError('This is not an Android manifest: its first tag is not <manifest>.');

  const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(NS, name) ?? '';
  const bool = (v: string) => (v === 'true' ? true : v === 'false' ? false : null);
  const int = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);
  const kids = (el: Element | undefined, tag: string) => [...(el?.children ?? [])].filter((c) => c.nodeName === tag);
  const pkg = root.getAttribute('package') ?? '';
  const full = (n: string) => (n.startsWith('.') ? pkg + n : n && !n.includes('.') && pkg ? `${pkg}.${n}` : n);

  const app = kids(root, 'application')[0];
  const sdk = kids(root, 'uses-sdk')[0];
  const permissions = ['uses-permission', 'uses-permission-sdk-23'].flatMap((t) => kids(root, t)).map((p) => attr(p, 'name'));
  const components = KINDS.flatMap((kind) =>
    kids(app, kind).map((el): Component => {
      const filters = kids(el, 'intent-filter');
      const names = (f: Element, tag: string) => kids(f, tag).map((c) => attr(c, 'name'));
      const links = filters
        .filter((f) => names(f, 'action').includes('android.intent.action.VIEW') && names(f, 'category').includes('android.intent.category.BROWSABLE'))
        .flatMap((f) => {
          // Android combines every scheme, host and path in one filter.
          const all = (n: string) => [...new Set(kids(f, 'data').map((d) => attr(d, n)).filter(Boolean))];
          const paths = ['path', 'pathPrefix', 'pathPattern'].flatMap(all);
          const hosts = all('host');
          const verified = attr(f, 'autoVerify') === 'true';
          return all('scheme').flatMap((s) =>
            (hosts.length ? hosts : ['']).flatMap((h) =>
              (paths.length ? paths : ['']).map((p) => ({ url: `${s}://${h}${p}`, web: s === 'http' || s === 'https', verified })),
            ),
          );
        });
      return {
        kind,
        name: full(attr(el, 'name')),
        exported: bool(attr(el, 'exported')),
        permission: attr(el, 'permission') || (kind === 'provider' ? attr(el, 'readPermission') && attr(el, 'writePermission') : '') || attr(app, 'permission'),
        hasFilter: filters.length > 0,
        launcher: filters.some((f) => names(f, 'category').includes('android.intent.category.LAUNCHER')),
        links,
      };
    }),
  );
  return {
    pkg,
    versionName: attr(root, 'versionName'),
    versionCode: attr(root, 'versionCode'),
    minSdk: int(attr(sdk, 'minSdkVersion')),
    targetSdk: int(attr(sdk, 'targetSdkVersion')),
    debuggable: attr(app, 'debuggable') === 'true',
    allowBackup: bool(attr(app, 'allowBackup')),
    cleartext: bool(attr(app, 'usesCleartextTraffic')),
    networkConfig: attr(app, 'networkSecurityConfig') !== '',
    permissions: [...new Set(permissions.filter(Boolean))].sort(),
    components,
  };
}

/** Before Android 12, a component with an intent filter was exported unless it said otherwise. */
export const isExported = (c: Component) => c.exported ?? c.hasFilter;

type Risk = 'restricted' | 'sensitive' | 'normal';
interface PermissionInfo {
  risk: Risk;
  note: string;
}

/** `restricted`: Google Play asks for a declaration or limits use. `sensitive`: the user must agree while using the app. */
const PERMISSIONS: Record<string, PermissionInfo> = Object.fromEntries(
  (
    [
      ['restricted', 'Reads or sends text messages', 'READ_SMS SEND_SMS RECEIVE_SMS RECEIVE_MMS RECEIVE_WAP_PUSH'],
      ['restricted', 'Reads or changes the call log', 'READ_CALL_LOG WRITE_CALL_LOG PROCESS_OUTGOING_CALLS'],
      ['restricted', 'Reads location while the app is closed', 'ACCESS_BACKGROUND_LOCATION'],
      ['restricted', 'Reads every file on shared storage', 'MANAGE_EXTERNAL_STORAGE'],
      ['restricted', 'Sees every installed app', 'QUERY_ALL_PACKAGES'],
      ['restricted', 'Asks to install other apps', 'REQUEST_INSTALL_PACKAGES'],
      ['restricted', 'Reads all photos or videos', 'READ_MEDIA_IMAGES READ_MEDIA_VIDEO'],
      ['restricted', 'Sets exact alarms', 'USE_EXACT_ALARM'],
      ['restricted', 'Shows full-screen notifications', 'USE_FULL_SCREEN_INTENT'],
      ['sensitive', 'Draws over other apps', 'SYSTEM_ALERT_WINDOW'],
      ['sensitive', 'Reads location', 'ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION ACCESS_MEDIA_LOCATION'],
      ['sensitive', 'Uses the camera', 'CAMERA'],
      ['sensitive', 'Records audio', 'RECORD_AUDIO'],
      ['sensitive', 'Reads or changes contacts and accounts', 'READ_CONTACTS WRITE_CONTACTS GET_ACCOUNTS'],
      ['sensitive', 'Reads or changes the calendar', 'READ_CALENDAR WRITE_CALENDAR'],
      ['sensitive', 'Reads phone state or numbers', 'READ_PHONE_STATE READ_PHONE_NUMBERS'],
      ['sensitive', 'Makes or answers calls', 'CALL_PHONE ANSWER_PHONE_CALLS ADD_VOICEMAIL USE_SIP ACCEPT_HANDOVER'],
      ['sensitive', 'Reads or writes shared storage', 'READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE'],
      ['sensitive', 'Reads audio files', 'READ_MEDIA_AUDIO'],
      ['sensitive', 'Reads photos the user picks', 'READ_MEDIA_VISUAL_USER_SELECTED'],
      ['sensitive', 'Reads body sensors or activity', 'BODY_SENSORS BODY_SENSORS_BACKGROUND ACTIVITY_RECOGNITION'],
      ['sensitive', 'Connects to nearby devices', 'BLUETOOTH_SCAN BLUETOOTH_CONNECT BLUETOOTH_ADVERTISE NEARBY_WIFI_DEVICES UWB_RANGING'],
      ['sensitive', 'Shows notifications', 'POST_NOTIFICATIONS'],
    ] as [Risk, string, string][]
  ).flatMap(([risk, note, names]) => names.split(' ').map((n) => [`android.permission.${n}`, { risk, note }])),
);

export const permissionInfo = (p: string): PermissionInfo => PERMISSIONS[p] ?? { risk: 'normal', note: '' };
export const shortName = (n: string) => n.slice(n.lastIndexOf('.') + 1);

export function findings(m: Manifest): Finding[] {
  const out: Finding[] = [];
  if (m.debuggable)
    out.push({ severity: 'high', title: 'The app is debuggable', detail: 'Anyone with the device can read its data and run code in it. Normal for a debug build, never for a release.' });
  if (m.cleartext)
    out.push({
      severity: 'high',
      title: 'Unencrypted HTTP is allowed',
      detail: m.networkConfig
        ? 'usesCleartextTraffic is true. A network security config is also set and takes priority on Android 7 and later, so check that file.'
        : 'usesCleartextTraffic is true, so traffic can be read or changed on the network.',
    });
  if (m.allowBackup !== false)
    out.push({
      severity: 'low',
      title: 'App data can be backed up',
      detail: `allowBackup is ${m.allowBackup ? 'true' : 'not set, which means true'}. Make sure tokens and private data are left out by your backup rules.`,
    });
  for (const c of m.components) {
    const title = `${shortName(c.name)} (${c.kind})`;
    if (c.exported === null && c.hasFilter)
      out.push({
        severity: (m.targetSdk ?? 31) >= 31 ? 'high' : 'medium',
        title,
        detail: 'Has an intent filter but does not set android:exported. Apps targeting Android 12 or later will not install.',
      });
    else if (isExported(c) && !c.permission && !c.launcher) {
      const detail = c.links.length
        ? 'Opens from links, so it must be exported. Check everything it reads from the link.'
        : 'Any app on the device can reach it, and no permission guards it. Set exported to false if other apps do not need it.';
      out.push({ severity: c.kind === 'provider' ? 'high' : c.links.length ? 'low' : 'medium', title, detail });
    }
    if (c.links.some((l) => l.web && !l.verified))
      out.push({ severity: 'low', title, detail: 'Handles web links without autoVerify, so Android opens them in the browser instead.' });
  }
  for (const p of m.permissions) {
    const info = permissionInfo(p);
    if (info.risk === 'restricted')
      out.push({ severity: 'medium', title: shortName(p), detail: `${info.note}. Google Play limits this permission or asks you to justify it.` });
  }
  return out;
}

export interface Change {
  kind: 'added' | 'removed' | 'changed';
  what: string;
  detail: string;
  /** Worth a second look before release. */
  risky: boolean;
}

export function compareManifests(a: Manifest, b: Manifest): Change[] {
  const out: Change[] = [];
  const show = (v: unknown) => (v === null || v === '' ? 'not set' : String(v));
  const field = (what: string, x: unknown, y: unknown, risky = false) => {
    if (x !== y) out.push({ kind: 'changed', what, detail: `${show(x)} → ${show(y)}`, risky });
  };
  field('Package', a.pkg, b.pkg, true);
  field('Version', `${a.versionName} (${a.versionCode})`, `${b.versionName} (${b.versionCode})`);
  field('minSdk', a.minSdk, b.minSdk, (b.minSdk ?? 0) > (a.minSdk ?? 0));
  field('targetSdk', a.targetSdk, b.targetSdk);
  field('debuggable', a.debuggable, b.debuggable, b.debuggable);
  field('allowBackup', a.allowBackup, b.allowBackup, b.allowBackup !== false);
  field('usesCleartextTraffic', a.cleartext, b.cleartext, b.cleartext === true);

  for (const p of b.permissions)
    if (!a.permissions.includes(p))
      out.push({ kind: 'added', what: shortName(p), detail: `Permission. ${permissionInfo(p).note || 'Granted automatically or defined by another app or library'}.`, risky: permissionInfo(p).risk !== 'normal' });
  for (const p of a.permissions) if (!b.permissions.includes(p)) out.push({ kind: 'removed', what: shortName(p), detail: 'Permission.', risky: false });

  const key = (c: Component) => `${c.kind} ${c.name}`;
  const before = new Map(a.components.map((c) => [key(c), c]));
  const after = new Map(b.components.map((c) => [key(c), c]));
  for (const [k, c] of after) {
    const old = before.get(k);
    const open = isExported(c);
    if (!old) out.push({ kind: 'added', what: c.name, detail: `${c.kind}, ${open ? 'reachable by other apps' : 'private'}.`, risky: open && !c.permission });
    else {
      field(`${c.name} exported`, isExported(old), open, open);
      field(`${c.name} permission`, old.permission, c.permission, !c.permission && open);
      field(`${c.name} links`, old.links.map((l) => l.url).sort().join(', '), c.links.map((l) => l.url).sort().join(', '));
    }
  }
  for (const [k, c] of before) if (!after.has(k)) out.push({ kind: 'removed', what: c.name, detail: `${c.kind}.`, risky: false });
  return out.sort((x, y) => Number(y.risky) - Number(x.risky));
}
