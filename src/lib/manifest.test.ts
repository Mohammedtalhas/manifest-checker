// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { compareManifests, findings, isExported, parseManifest } from './manifest';
import { sampleAfter, sampleBefore } from './sample';

const doc = (app: string, attrs = 'android:allowBackup="false"', target = 34) =>
  parseManifest(`<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="a.b"><uses-sdk android:targetSdkVersion="${target}"/><application ${attrs}>${app}</application></manifest>`);
const FILTER = '<intent-filter><action android:name="x"/></intent-filter>';

describe('parseManifest', () => {
  const m = parseManifest(sampleAfter);
  it('reads the basics and completes short names', () => {
    expect(m).toMatchObject({ pkg: 'com.example.shop', versionName: '2.4.0', minSdk: 24, targetSdk: 35, cleartext: true, allowBackup: null });
    expect(m.components.map((c) => c.name)).toContain('com.example.shop.MainActivity');
  });
  it('reads links', () => {
    expect(m.components.flatMap((c) => c.links)).toEqual([
      { url: 'https://shop.example.com/product', web: true, verified: true },
      { url: 'shop://promo', web: false, verified: false },
    ]);
  });
  it('works with any namespace prefix', () => {
    const x = parseManifest('<manifest xmlns:q="http://schemas.android.com/apk/res/android" package="a"><application q:debuggable="true"/></manifest>');
    expect(x.debuggable).toBe(true);
  });
  it('rejects other files clearly', () => {
    expect(() => parseManifest('\u0003\u0000\u0008\u0000')).toThrow(/compiled/);
    expect(() => parseManifest('<html></html>')).toThrow(/not an Android manifest/);
    expect(() => parseManifest('nope')).toThrow(/not valid XML/);
  });
});

describe('exported rules', () => {
  it('follows Android defaults', () => {
    expect(doc('<service android:name=".A"/>').components.map(isExported)).toEqual([false]);
    expect(doc(`<service android:name=".A">${FILTER}</service>`, undefined, 30).components.map(isExported)).toEqual([true]);
  });
  it('flags a missing exported value, by target SDK', () => {
    const sev = (t: number) => findings(doc(`<service android:name=".A">${FILTER}</service>`, undefined, t))[0].severity;
    expect(sev(34)).toBe('high');
    expect(sev(30)).toBe('medium');
  });
  it('accepts guarded, private and launcher components', () => {
    expect(findings(doc('<service android:name=".A" android:exported="true" android:permission="p"/><receiver android:name=".B" android:exported="false"/>'))).toEqual([]);
    expect(findings(parseManifest(sampleBefore))).toEqual([]);
  });
  it('needs both read and write permission to guard a provider', () => {
    const p = (a: string) => findings(doc(`<provider android:name=".P" android:exported="true" ${a}/>`)).length;
    expect(p('android:readPermission="r"')).toBe(1);
    expect(p('android:readPermission="r" android:writePermission="w"')).toBe(0);
  });
});

it('finds the problems planted in the sample', () => {
  const titles = findings(parseManifest(sampleAfter)).map((f) => f.title);
  expect(titles).toEqual(expect.arrayContaining(['Unencrypted HTTP is allowed', 'App data can be backed up', 'FilesProvider (provider)', 'EventReceiver (receiver)', 'READ_SMS']));
  expect(titles).not.toContain('MainActivity (activity)');
});

it('compares releases, risky changes first', () => {
  const c = compareManifests(parseManifest(sampleBefore), parseManifest(sampleAfter));
  expect(c.find((x) => x.what === 'READ_SMS')).toMatchObject({ kind: 'added', risky: true });
  expect(c.find((x) => x.what === 'allowBackup')).toMatchObject({ detail: 'false → not set', risky: true });
  expect(c.find((x) => x.what === 'Version')).toMatchObject({ risky: false });
  expect(c[0].risky).toBe(true);
  expect(compareManifests(parseManifest(sampleAfter), parseManifest(sampleAfter))).toEqual([]);
});
