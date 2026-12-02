import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const releaseDir = path.join(projectDir, 'release');
const isPrebuilt = process.argv.includes('--prebuilt');
const outZip = path.join(
  releaseDir,
  isPrebuilt ? 'aloms-english-center-lms-prebuilt.zip' : 'aloms-english-center-lms.zip'
);

if (isPrebuilt) {
  const hasDist = fs.existsSync(path.join(projectDir, 'dist', 'index.html'));
  const hasServerDist = fs.existsSync(path.join(projectDir, 'dist-server', 'server', 'index.js'));
  if (!hasDist || !hasServerDist) {
    console.error('Missing dist/ or dist-server/. Run npm run build first.');
    process.exit(1);
  }
}

const skipDirs = isPrebuilt
  ? ['node_modules', '.git', '.playwright-cli', 'release']
  : ['node_modules', '.git', '.playwright-cli', 'dist', 'dist-server', 'release'];

const pythonScript = `
import os, zipfile

src_dir = ${JSON.stringify(projectDir)}
out_zip = ${JSON.stringify(outZip)}
skip_dirs = set(${JSON.stringify(skipDirs)})
skip_files = {'.env', '.DS_Store', 'walkthrough.md', 'metadata.json'}
allow_hidden_files = {'.env.example', '.gitignore', '.gitattributes', '.htaccess.example'}
allow_hidden_dirs = {'.github'}

os.makedirs(os.path.dirname(out_zip), exist_ok=True)
with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(src_dir):
        dirs[:] = [
            d for d in dirs
            if d not in skip_dirs and (not d.startswith('.') or d in allow_hidden_dirs)
        ]
        rel_root = os.path.relpath(root, src_dir)
        for fname in files:
            if fname in skip_files:
                continue
            if fname.startswith('.') and fname not in allow_hidden_files and not rel_root.startswith('.github'):
                continue
            if fname.endswith(('.sqlite', '.sqlite-wal', '.sqlite-shm', '.sqlite-journal')):
                continue
            if rel_root.startswith('storage') and ('backups' in rel_root or 'uploads' in rel_root):
                continue
            full_path = os.path.join(root, fname)
            arcname = os.path.join('aloms-english-center-lms', rel_root, fname) if rel_root != '.' else os.path.join('aloms-english-center-lms', fname)
            zf.write(full_path, arcname)
print(f"Packaged cleanly to {out_zip} ({os.path.getsize(out_zip)} bytes)")
`;

if (fs.existsSync(outZip)) {
  fs.unlinkSync(outZip);
}

const proc = spawnSync('python3', ['-c', pythonScript], { stdio: 'inherit' });
if (proc.status !== 0) {
  process.exit(proc.status ?? 1);
}
