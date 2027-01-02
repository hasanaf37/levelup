import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const DIST_APK_DIR = path.join(ROOT, 'dist-apk');
const DEFAULT_JBR = 'C:\\Program Files\\Android\\Android Studio\\jbr';
const DEFAULT_SDK = path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');

function resolveJavaHome() {
  if (fs.existsSync(path.join(DEFAULT_JBR, 'bin', 'java.exe'))) {
    return DEFAULT_JBR;
  }
  if (process.env.JAVA_HOME && fs.existsSync(path.join(process.env.JAVA_HOME, 'bin', 'java.exe'))) {
    return process.env.JAVA_HOME;
  }
  throw new Error('OpenJDK 21 not found. Expected Android Studio JBR at: ' + DEFAULT_JBR);
}

function resolveAndroidSdk() {
  const candidates = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, DEFAULT_SDK].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'platforms'))) {
      return dir;
    }
  }
  throw new Error('Android SDK not found. Expected at: ' + DEFAULT_SDK);
}

function escapeLocalPropsPath(p) {
  return p.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
}

function main() {
  const javaHome = resolveJavaHome();
  const androidSdk = resolveAndroidSdk();

  console.log(`[build-apk] JAVA_HOME   = ${javaHome}`);
  console.log(`[build-apk] ANDROID_SDK = ${androidSdk}`);

  // 1. Copy web assets into www/
  execFileSync(process.execPath, [path.join(__dirname, 'prepare-www.mjs')], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  // 2. Sync Capacitor Android project
  const env = {
    ...process.env,
    JAVA_HOME: javaHome,
    ANDROID_HOME: androidSdk,
    ANDROID_SDK_ROOT: androidSdk,
    PATH: `${path.join(javaHome, 'bin')};${process.env.PATH || ''}`,
  };

  execSync('npx cap sync android', { cwd: ROOT, stdio: 'inherit', env });

  // 3. Ensure android/local.properties points to SDK
  const localPropsPath = path.join(ANDROID_DIR, 'local.properties');
  fs.writeFileSync(localPropsPath, `sdk.dir=${escapeLocalPropsPath(androidSdk)}\n`, 'utf8');

  // 4. Build Debug APK with Gradle
  const gradlew = path.join(ANDROID_DIR, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
  if (!fs.existsSync(gradlew)) {
    throw new Error('Gradle wrapper not found at: ' + gradlew);
  }

  console.log('[build-apk] Running Gradle assembleDebug...');
  execFileSync(gradlew, ['assembleDebug'], {
    cwd: ANDROID_DIR,
    stdio: 'inherit',
    env,
    shell: process.platform === 'win32',
  });

  // 5. Copy output APK to dist-apk/
  const builtApk = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  if (!fs.existsSync(builtApk)) {
    throw new Error('Built APK not found at: ' + builtApk);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const appVersion = String(pkg.version || '1.2.0').trim();
  fs.mkdirSync(DIST_APK_DIR, { recursive: true });
  const targetApk = path.join(DIST_APK_DIR, `LevelUP-v${appVersion}.apk`);
  fs.copyFileSync(builtApk, targetApk);

  const sizeBytes = fs.statSync(targetApk).size;
  const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(2);
  console.log(`[build-apk] SUCCESS! APK saved to: ${targetApk} (${sizeMB} MB / ${sizeBytes} bytes)`);
}

main();
