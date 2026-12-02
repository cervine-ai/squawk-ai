// Publishes a release to the public releases repo, which is where both apps' in-app
// updaters look for new versions:
//   - the Android APK (the phone app downloads it)
//   - the Windows installer, its .blockmap and latest.yml (an installed PC app updates
//     itself from these), plus the portable exe
//
// Usage (after npm run dist and npm run mobile:apk):
//   npm run release            (notes come from the version's entry in src/js/changelog.js)
//   npm run release -- "Other notes"   (overrides them)
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const REPO = 'cervine-ai/squawk-ai-releases';
const root = path.join(__dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const fail = (msg) => { console.error(msg); process.exit(1); };

// The in-app update log (src/js/changelog.js) must describe this version; it is also the release notes.
const log = require(path.join(root, 'src', 'js', 'changelog.js'))[0];
if (log?.v !== version) fail(`src/js/changelog.js has no entry for ${version} at the top. Add one first.`);
const notes = process.argv.slice(2).join(' ').trim() || log.items.map((t) => `- ${t}`).join('\n');

// Android: the versionName baked into the APK must match, or the app would offer this update forever.
const built = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!fs.existsSync(built)) fail('No APK found. Run "npm run mobile:apk" first.');
const gradle = fs.readFileSync(path.join(root, 'android', 'app', 'build.gradle'), 'utf8');
if (!gradle.includes(`versionName "${version}"`)) fail(`android/app/build.gradle is not at ${version}. Rebuild with "npm run mobile:apk".`);

// Windows: latest.yml must describe this version and point at the installer next to it.
const win = path.join(root, 'dist', version);
const setup = path.join(win, `Squawk-AI-Setup-${version}.exe`);
const yml = path.join(win, 'latest.yml');
const winFiles = [setup, `${setup}.blockmap`, yml, path.join(win, `Squawk-AI-${version}-portable.exe`)];
for (const f of winFiles) if (!fs.existsSync(f)) fail(`Missing ${path.relative(root, f)}. Run "npm run dist" first.`);
const latest = fs.readFileSync(yml, 'utf8');
if (!latest.includes(`version: ${version}`) || !latest.includes(`url: ${path.basename(setup)}`)) fail('dist latest.yml does not match this version and installer.');

const gh = fs.existsSync('C:\\Program Files\\GitHub CLI\\gh.exe') ? 'C:\\Program Files\\GitHub CLI\\gh.exe' : 'gh';
const apk = path.join(os.tmpdir(), `squawk-ai-${version}.apk`);
fs.copyFileSync(built, apk);

execFileSync(gh, ['release', 'create', `v${version}`, apk, ...winFiles, '--repo', REPO, '--title', `Squawk AI ${version}`, '--notes', notes], { stdio: 'inherit' });
fs.rmSync(apk, { force: true });
console.log(`Published v${version} to https://github.com/${REPO}/releases`);
