const wrap = (version: string, code: number, body: string, app: string, appAttrs: string) => `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.example.shop"
    android:versionCode="${code}" android:versionName="${version}">
  <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="35" />
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.CAMERA" />
  ${body}
  <application ${appAttrs}>
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
      <intent-filter android:autoVerify="true">
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="https" android:host="shop.example.com" android:pathPrefix="/product" />
      </intent-filter>
    </activity>
    <service android:name=".SyncService" android:exported="false" />
    ${app}
  </application>
</manifest>`;

export const sampleBefore = wrap('2.3.0', 230, '', '', 'android:allowBackup="false"');

export const sampleAfter = wrap(
  '2.4.0',
  240,
  `<uses-permission android:name="android.permission.READ_SMS" />
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`,
  `<activity android:name=".PromoActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="shop" android:host="promo" />
      </intent-filter>
    </activity>
    <receiver android:name="com.example.sdk.EventReceiver" android:exported="true" />
    <provider android:name=".FilesProvider" android:authorities="com.example.shop.files" android:exported="true" />`,
  'android:usesCleartextTraffic="true"',
);
