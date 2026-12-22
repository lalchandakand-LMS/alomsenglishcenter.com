import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(__dirname, '..');
const releaseDir = path.join(projectDir, 'release');
const outZip = path.join(releaseDir, 'aloms-english-center-lms.zip');

const pythonCheck = spawnSync('python3', ['--version'], { encoding: 'utf8' });
if (pythonCheck.status !== 0) {
  console.error('Python 3 is required to create the cPanel release ZIP. Install Python 3 and retry.');
  process.exit(pythonCheck.status ?? 1);
}
const pythonVersion = String(pythonCheck.stdout || pythonCheck.stderr || '').match(/Python (\\d+)\\.(\\d+)/);
if (!pythonVersion || Number(pythonVersion[1]) < 3 || (Number(pythonVersion[1]) === 3 && Number(pythonVersion[2]) < 8)) {
  console.error('Python 3.8 or newer is required to create the cPanel release ZIP.');
  process.exit(1);
}

const requiredRuntimeFiles = [
  'app.js', 'package.json', 'package-lock.json',
  'dist/index.html', 'dist-server/server/index.js',
  'node_modules/tsx/package.json', 'node_modules/esbuild/package.json',
  'node_modules/@esbuild/linux-x64/bin/esbuild',
  'node_modules/express/package.json', 'node_modules/mysql2/package.json',
  'node_modules/dotenv/package.json',
];
const missingRuntimeFiles = requiredRuntimeFiles.filter((file) => !fs.existsSync(path.join(projectDir, file)));
if (missingRuntimeFiles.length > 0) {
  console.error('Cannot package release; required runtime files are missing:');
  for (const file of missingRuntimeFiles) console.error('  - ' + file);
  console.error('Run npm ci, npm run build, and npm prune --omit=dev before packaging.');
  process.exit(1);
}
const pythonScript = `
import os, zipfile

src_dir = ${JSON.stringify(projectDir)}
out_zip = ${JSON.stringify(outZip)}
skip_dirs = {'.git', '.github', '.playwright-cli', 'release', 'docs', 'documents', 'tests', 'storage'}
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
            # Never bundle source/release archives inside the deployment package.
            if fname.lower().endswith('.zip'):
                continue
            if fname.startswith('.') and fname not in allow_hidden_files and not rel_root.startswith('.github'):
                continue
            if fname.endswith(('.sqlite', '.sqlite-wal', '.sqlite-shm', '.sqlite-journal')):
                continue
            # Runtime packages do not need source maps. They inflate extracted
            # node_modules on quota-limited cPanel hosts and can exhaust /tmp.
            if rel_root.startswith('node_modules') and fname.endswith('.map'):
                continue
            if rel_root.startswith('storage') and ('backups' in rel_root or 'uploads' in rel_root):
                continue
            full_path = os.path.join(root, fname)
            # Put app files directly at the archive root so cPanel's Application Root
            # contains app.js, install.sh, package.json, and the server/ directory.
            arcname = os.path.join(rel_root, fname) if rel_root != '.' else fname
            zf.write(full_path, arcname)
required = [
    'app.js', 'package.json', 'package-lock.json',
    'dist/index.html', 'dist-server/server/index.js',
    'node_modules/tsx/package.json', 'node_modules/esbuild/package.json',
    'node_modules/@esbuild/linux-x64/bin/esbuild',
    'node_modules/express/package.json', 'node_modules/mysql2/package.json',
    'node_modules/dotenv/package.json',
]
with zipfile.ZipFile(out_zip, 'r') as zf:
    names = set(zf.namelist())
    missing = [name for name in required if name not in names]
    if missing:
        raise RuntimeError('Release ZIP is missing required runtime files: ' + ', '.join(missing))
print(f"Packaged and verified cleanly to {out_zip} ({os.path.getsize(out_zip)} bytes)")
`;

if (fs.existsSync(outZip)) {
  fs.unlinkSync(outZip);
}

const proc = spawnSync('python3', ['-c', pythonScript], { stdio: 'inherit' });
if (proc.status !== 0) {
  process.exit(proc.status ?? 1);
}
