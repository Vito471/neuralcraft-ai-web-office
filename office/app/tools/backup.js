#!/usr/bin/env node
// Makes a backup of a client's site and proves it can be restored: the zip is unpacked again in a temporary
// folder and every file is compared with the original by its SHA-256 fingerprint.
//   node office/app/tools/backup.js clients/<id> [--to "E:/Backups"]   (--to also keeps a second copy elsewhere)
// Writes clients/<id>/backups/<id>-site-<date>.zip and a .json list of fingerprints next to it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function files(dir, base = dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, d.name); if (d.isDirectory()) files(f, base, out); else out.push(path.relative(base, f).replace(/\\/g, '/')); }
  return out;
}
const fingerprints = (dir) => Object.fromEntries(files(dir).sort().map((f) => [f, sha(path.join(dir, f))]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function run(cmd, args, cwd) { const r = spawnSync(cmd, args, { cwd, windowsHide: true, encoding: 'utf8' }); if (r.error || r.status !== 0) throw new Error(`${path.basename(cmd)} failed: ${(r.error && r.error.message) || r.stderr || 'exit ' + r.status}`); }
const WIN = process.platform === 'win32', TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'); // Windows' own tar writes and reads zip files

function unpackAndCompare(zip, want) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-check-'));
  try { if (WIN) run(TAR, ['-xf', zip, '-C', tmp]); else run('unzip', ['-q', zip, '-d', tmp]); return same(fingerprints(tmp), want); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
function backup(clientDir, { to } = {}) {
  clientDir = path.resolve(clientDir);
  const site = path.join(clientDir, 'site'); if (!fs.existsSync(path.join(site, 'index.html'))) throw new Error('there is no site/index.html to back up');
  const dir = path.join(clientDir, 'backups'); fs.mkdirSync(dir, { recursive: true });
  const name = `${path.basename(clientDir)}-site-${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`, zip = path.join(dir, name + '.zip');
  fs.rmSync(zip, { force: true });
  const want = fingerprints(site), top = fs.readdirSync(site);
  if (WIN) run(TAR, ['-a', '-cf', zip, ...top.map((x) => './' + x)], site); else run('zip', ['-qr', zip, '.'], site);
  if (!unpackAndCompare(zip, want)) { fs.rmSync(zip, { force: true }); throw new Error('the zip did not unpack to the same files, so it was thrown away'); }
  const info = { zip: name + '.zip', made: new Date().toISOString(), files: Object.keys(want).length, bytes: fs.statSync(zip).size, sha256: sha(zip), restoreTested: true, copies: [], fingerprints: want };
  if (to) { fs.mkdirSync(to, { recursive: true }); const c = path.join(path.resolve(to), name + '.zip'); fs.copyFileSync(zip, c); if (sha(c) !== info.sha256) throw new Error('the second copy is damaged'); info.copies.push(c); }
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(info, null, 1));
  return { ...info, path: zip };
}
// Newest backup of a client that is still whole, and whether it holds the site as it is now.
function latest(clientDir) {
  const dir = path.join(clientDir, 'backups'); if (!fs.existsSync(dir)) return null;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort().reverse()) {
    try { const i = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), z = path.join(dir, i.zip); if (sha(z) !== i.sha256) continue; return { ...i, path: z, current: same(fingerprints(path.join(clientDir, 'site')), i.fingerprints) }; } catch {}
  }
  return null;
}
module.exports = { backup, latest, fingerprints };

if (require.main === module) {
  const dir = process.argv[2], k = process.argv.indexOf('--to');
  if (!dir || !fs.existsSync(dir)) { console.error('Usage: node office/app/tools/backup.js <client folder> [--to <second place>]'); process.exit(2); }
  try { const b = backup(dir, { to: k > 0 ? process.argv[k + 1] : '' }); console.log(`Backup made and restore-tested: ${b.path}\n${b.files} files, ${Math.round(b.bytes / 1024)} KB, SHA-256 ${b.sha256}${b.copies.length ? '\nSecond copy: ' + b.copies[0] : '\nThis copy is on the same computer as the site: keep a second one somewhere else.'}`); }
  catch (e) { console.error('Backup FAILED: ' + e.message); process.exit(1); }
}
