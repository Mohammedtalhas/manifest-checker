# Android Manifest Checker

Check an Android manifest for risky settings, and see what changed between two releases.

Everything runs in your browser. Files are never uploaded.

## Use it

```bash
npm install
npm run dev      # then drop a file on the page, or click "Sample"
npm test
npm run build
```

## What to open

Preferably the merged manifest from `build/intermediates/merged_manifests/`, because it includes what libraries add. For an
APK, use `apkanalyzer manifest print app.apk`. Compiled manifests copied straight out of an APK are not readable.

## What it shows

- Permissions that users must allow or that Google Play restricts
- Components other apps can reach, and missing `android:exported` values
- Debuggable, cleartext traffic and backup settings
- Links that open the app
- Changes between two releases, riskiest first

It reads the manifest only and does not replace a security review.

## Analytics

Production builds can use Google Analytics 4 (`VITE_GA_ID` in `.env.production`; leave it empty to turn it off). It loads
only after a visitor accepts, and never receives file names or contents.

## Deploy

`npm run deploy` builds the site and pushes it to the `gh-pages` branch.

Feedback: [talha5189s@gmail.com](mailto:talha5189s@gmail.com)

## Licence

[MIT](LICENSE)
