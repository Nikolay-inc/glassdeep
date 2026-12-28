/**
 * Сборка Android без Android Studio: сам находит Java и Android SDK.
 *  npm run android:apk    — для своего телефона: artifacts/android/glassdeep-<версия>-<сборка>-debug.apk.
 *  npm run android:bundle — для Google Play: …-test.aab, реклама тестовая. С -- --store реклама боевая: …-store.aab.
 * Ключ подписи — android/keystore.properties, в git его нет. Без ключа файл выйдет неподписанным.
 */
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const first = (list) => list.find((p) => p && existsSync(p));
const java = first([process.env.JAVA_HOME, '/Applications/Android Studio.app/Contents/jbr/Contents/Home', '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home', '/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home']);
const sdk = first([process.env.ANDROID_HOME, join(homedir(), 'Library/Android/sdk'), '/opt/homebrew/share/android-commandlinetools', join(homedir(), 'Android/Sdk')]);
if (!java || !sdk) {
  console.error(`Не нашлось: ${[!java && 'Java 21 (brew install openjdk@21)', !sdk && 'Android SDK (ставится вместе с Android Studio)'].filter(Boolean).join(', ')}`);
  process.exit(1);
}
const store = process.argv.includes('--store');
const bundle = process.argv.includes('bundle');
const env = { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk, ...(store ? { VITE_LIVE_ADS: '1' } : {}) };
const run = (cmd, args, cwd = '.') => execFileSync(cmd, args, { cwd, env, stdio: 'inherit' });

writeFileSync('android/local.properties', `sdk.dir=${sdk}\n`);
run('npm', ['run', '-s', 'build:app']);
run('npx', ['cap', 'sync', 'android']);
run('./gradlew', [bundle ? 'bundleRelease' : 'assembleDebug', '--console=plain', '-q'], 'android');

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const build = execSync('git rev-list --count HEAD').toString().trim();
const signed = existsSync('android/keystore.properties');
const name = `artifacts/android/glassdeep-${version}-${build}-${bundle ? `${store ? 'store' : 'test'}${signed ? '' : '-unsigned'}.aab` : 'debug.apk'}`;
mkdirSync('artifacts/android', { recursive: true });
copyFileSync(bundle ? 'android/app/build/outputs/bundle/release/app-release.aab' : 'android/app/build/outputs/apk/debug/app-debug.apk', name);
console.log(`✓ ${name}`);
if (bundle && !signed) console.log('Ключа нет, Google Play такой файл не примет: docs/release-checklist.md, раздел 3.');
