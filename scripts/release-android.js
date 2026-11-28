// Publishes the built Android APK as a GitHub release in the public releases repo,
// which is where the app's in-app updater looks for new versions.
//
// Usage (after npm run mobile:apk):
//   npm run mobile:release -- "What's new in this version"
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = 'cervine-ai/squawk-ai-releases';
const root = path.join(__dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const notes = process.argv.slice(2).join(' ').trim() || `Squawk AI ${version}`;

const built = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!fs.existsSync(built)) throw new Error('No APK found. Run "npm run mobile:apk" first.');

// The versionName baked into the APK must match, or the app would offer this update forever.
const gradle = fs.readFileSync(path.join(root, 'android', 'app', 'build.gradle'), 'utf8');
if (!gradle.includes(`versionName "${version}"`)) throw new Error(`android/app/build.gradle is not at ${version}. Rebuild with "npm run mobile:apk".`);

const gh = fs.existsSync('C:\\Program Files\\GitHub CLI\\gh.exe') ? 'C:\\Program Files\\GitHub CLI\\gh.exe' : 'gh';
const asset = path.join(os.tmpdir(), `squawk-ai-${version}.apk`);
fs.copyFileSync(built, asset);

execFileSync(gh, ['release', 'create', `v${version}`, asset, '--repo', REPO, '--title', `Squawk AI ${version}`, '--notes', notes], { stdio: 'inherit' });
fs.rmSync(asset, { force: true });
console.log(`Published v${version} to https://github.com/${REPO}/releases`);
