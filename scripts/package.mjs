import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const manifestPath = path.join(rootDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const version = manifest.version;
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

execFileSync('zip', ['-r', '-q', outFile, ...includePaths, '-x', '*.DS_Store', '*/.DS_Store'], {
  cwd: rootDir,
  stdio: 'inherit',
});

const stats = fs.statSync(outFile);
console.log(`Created: ${path.relative(rootDir, outFile)} (${(stats.size / 1024).toFixed(1)} KB)`);
