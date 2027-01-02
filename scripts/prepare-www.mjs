import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'www');
const VENDOR_CACHE = path.join(ROOT, '.vendor-cache');
const WWW_VENDOR = path.join(WWW, 'vendor');

const ENTRIES_TO_COPY = ['index.html', 'manifest.json', 'css', 'js', 'assets'];

const VENDOR_FILES = [
  {
    name: 'three.module.min.js',
    url: 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js',
  },
  {
    name: 'chart.umd.min.js',
    url: 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js',
  },
  {
    name: 'lucide.min.js',
    url: 'https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js',
  },
  {
    name: 'supabase.umd.min.js',
    url: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js',
  },
];

const WORKOUT_JPGS = ['pushup.jpg', 'squat.jpg', 'situp.jpg', 'lari.jpg', 'jalan-kaki.jpg'];

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function ensureVendorFiles() {
  fs.mkdirSync(VENDOR_CACHE, { recursive: true });
  fs.mkdirSync(WWW_VENDOR, { recursive: true });

  for (const item of VENDOR_FILES) {
    const cachedPath = path.join(VENDOR_CACHE, item.name);
    if (!fs.existsSync(cachedPath) || fs.statSync(cachedPath).size < 1024) {
      console.log(`[prepare-www] Downloading ${item.name}...`);
      const res = await fetch(item.url);
      if (!res.ok) {
        throw new Error(`Failed to download ${item.url}: HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(cachedPath, buf);
    }
    fs.copyFileSync(cachedPath, path.join(WWW_VENDOR, item.name));
  }

  // ESM wrapper so importmap "@supabase/supabase-js" resolves offline from UMD global
  const wrapper = [
    'const sb = globalThis.supabase;',
    'if (!sb || typeof sb.createClient !== "function") {',
    '  throw new Error("Offline Supabase bundle failed to load.");',
    '}',
    'export const createClient = (...args) => sb.createClient(...args);',
    'export default sb;',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(WWW_VENDOR, 'supabase.esm.js'), wrapper, 'utf8');
}

function optimizeMediaForMobile() {
  if (!hasFfmpeg()) {
    console.warn('[prepare-www] ffmpeg not found; using original media assets.');
    return;
  }

  // Keep intro.mp4 at FULL ORIGINAL 1080x1920 HD quality — lossless remux with +faststart
  const srcIntro = path.join(ROOT, 'assets', 'intro.mp4');
  const cachedIntro = path.join(VENDOR_CACHE, 'intro-hd-faststart.mp4');
  const destIntro = path.join(WWW, 'assets', 'intro.mp4');
  if (fs.existsSync(srcIntro)) {
    const srcMtime = fs.statSync(srcIntro).mtimeMs;
    const needsRemux = !fs.existsSync(cachedIntro) || fs.statSync(cachedIntro).mtimeMs < srcMtime;
    if (needsRemux) {
      console.log('[prepare-www] Remuxing intro.mp4 (HD lossless +faststart)...');
      execFileSync(
        'ffmpeg',
        ['-y', '-i', srcIntro, '-c:v', 'copy', '-an', '-movflags', '+faststart', cachedIntro],
        { stdio: 'ignore' }
      );
    }
    fs.copyFileSync(cachedIntro, destIntro);
    console.log(
      `[prepare-www] intro.mp4 (HD lossless): ${(fs.statSync(destIntro).size / 1024).toFixed(0)} KB`
    );
  }

  // Keep workout JPEGs (pushup, squat, situp, lari, jalan-kaki) at FULL ORIGINAL 1024x1024 HD quality
  console.log('[prepare-www] Preserving original HD workout images (no lossy downscale).');
}

function rewriteWwwIndexHtml() {
  const htmlPath = path.join(WWW, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');

  // Hapus Google Fonts agar APK 0 request eksternal saat dibuka (pakai font sistem Android yang instan)
  html = html.replace(
    /<!-- Google Fonts:[\s\S]*?<\/noscript>\s*/i,
    '<!-- Google Fonts dinonaktifkan di build APK untuk startup instan offline -->\n\n  '
  );

  html = html
    .replace(
      'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js',
      './vendor/three.module.min.js'
    )
    .replace(
      'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm',
      './vendor/supabase.esm.js'
    )
    .replace(
      '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js" defer></script>',
      '<script src="./vendor/supabase.umd.min.js" defer></script>\n  <script src="./vendor/chart.umd.min.js" defer></script>'
    )
    .replace(
      'https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js',
      './vendor/lucide.min.js'
    );

  // Verify all offline vendor references succeeded
  for (const token of ['./vendor/three.module.min.js', './vendor/supabase.esm.js', './vendor/supabase.umd.min.js', './vendor/chart.umd.min.js', './vendor/lucide.min.js']) {
    if (!html.includes(token)) {
      throw new Error(`Expected offline vendor reference missing in www/index.html: ${token}`);
    }
  }

  // Verify zero external CDN/font URLs remain inside www/index.html
  for (const forbidden of ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'unpkg.com']) {
    if (html.includes(forbidden)) {
      throw new Error(`Forbidden external URL still present in www/index.html: ${forbidden}`);
    }
  }

  fs.writeFileSync(htmlPath, html, 'utf8');
}

async function main() {
  fs.rmSync(WWW, { recursive: true, force: true });
  fs.mkdirSync(WWW, { recursive: true });

  for (const entry of ENTRIES_TO_COPY) {
    const src = path.join(ROOT, entry);
    const dest = path.join(WWW, entry);
    if (!fs.existsSync(src)) {
      console.warn(`[prepare-www] Skipped missing entry: ${entry}`);
      continue;
    }
    fs.cpSync(src, dest, { recursive: true });
  }

  await ensureVendorFiles();
  optimizeMediaForMobile();
  rewriteWwwIndexHtml();

  console.log(`[prepare-www] Ready (offline vendor bundled & mobile-optimized): ${WWW}`);
}

main().catch((err) => {
  console.error('[prepare-www] ERROR:', err.message);
  process.exit(1);
});
