import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const manifestPath = path.join(rootDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const version = manifest.version;
if (typeof version !== 'string' || !SEMVER_PATTERN.test(version)) {
  throw new Error(`Invalid manifest.version: ${String(version)}`);
}

const distDir = path.join(rootDir, 'dist');
const outFile = path.join(distDir, `simple-url-v${version}.zip`);

fs.mkdirSync(distDir, { recursive: true });
if (fs.existsSync(outFile)) {
  fs.unlinkSync(outFile);
}

const includePaths = ['manifest.json', 'src', 'icons', '_locales'];
for (const rel of includePaths) {
  const abs = path.join(rootDir, rel);
  if (!fs.existsSync(abs)) {
    throw new Error(`Required path missing: ${rel}`);
  }
}

const excludePatterns = [
  '.DS_Store',
  '*.DS_Store',
  '*/.DS_Store',
  '*.swp',
  '.*.swp',
  '*/.*.swp',
  '*~',
  '*.map',
  'Thumbs.db',
  '*/Thumbs.db',
];

execFileSync('zip', ['-r', '-q', outFile, ...includePaths, '-x', ...excludePatterns], {
  cwd: rootDir,
  stdio: 'inherit',
});

const stats = fs.statSync(outFile);
console.log(`Created: ${path.relative(rootDir, outFile)} (${(stats.size / 1024).toFixed(1)} KB)`);
