const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const script = fs.readFileSync(process.argv[2] || path.join(__dirname, 'vps-safe-pull.sh'), 'utf8');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'offer-pull-')), repo = path.join(work, 'repo');
fs.mkdirSync(repo);
function git(...args) {
  const r = spawnSync('git', args, { cwd:repo, encoding:'utf8' });
  assert.equal(r.status, 0, r.stderr); return r.stdout.trim();
}
function write(file, value) { const target = path.join(repo, file); fs.mkdirSync(path.dirname(target), { recursive:true }); fs.writeFileSync(target, value); }
try {
  git('init', '-b', 'main'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  write('api/src/main.ts', "const storefrontSnippetFiles = ['existing.html'];\n// old source\n");
  write('api/upload/images/customer.webp', 'preserve uploaded cover');
  write('api/backup/db/customer.bson', 'preserve database backup');
  write('other-app-file', 'preserve deletion');
  git('add', '.'); git('commit', '-m', 'base'); const base = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/amolbooks/deployed', base);
  write('api/src/main.ts', 'unrelated target main must not replace VPS main');
  write('api/upload/images/customer.webp', 'bad tracked overwrite');
  fs.unlinkSync(path.join(repo, 'other-app-file'));
  write('scripts/install-offer-landings.cjs', fs.readFileSync(path.join(__dirname, 'install-offer-landings.cjs')));
  write('gtm-snippets/offers-landing-pages.html', 'offers snippet');
  git('add', '-A'); git('commit', '-m', 'focused release with unrelated fixture changes');
  git('branch', 'codex/offers-fixture'); git('checkout', '--detach', base); git('remote', 'add', 'origin', repo);
  const local = "// newer VPS-only route\nconst storefrontSnippetFiles = ['existing.html'];\n// keep checkout integration\n";
  write('api/src/main.ts', local);
  const run = (argv = [], extra = {}) => spawnSync('bash', ['-s', '--', ...argv], { cwd:repo, input:script, encoding:'utf8',
    env:{ ...process.env, AMOL_REPO_ROOT:repo, AMOL_DEPLOY_BRANCH:'codex/offers-fixture', AMOL_DEPLOY_SCOPE:'offer-landings', AMOL_SNAPSHOT_ROOT:work, ...extra } });
  let result = run(['--dry-run']); assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(path.join(repo, 'api/src/main.ts'), 'utf8'), local);
  assert.equal(fs.existsSync(path.join(repo, 'gtm-snippets/offers-landing-pages.html')), false);
  result = run(); assert.equal(result.status, 0, result.stderr);
  const installed = fs.readFileSync(path.join(repo, 'api/src/main.ts'), 'utf8');
  assert.equal(installed.replace("\n    'offers-landing-pages.html',", ''), local);
  assert.equal(fs.readFileSync(path.join(repo, 'gtm-snippets/offers-landing-pages.html'), 'utf8'), 'offers snippet');
  assert.equal(fs.readFileSync(path.join(repo, 'api/upload/images/customer.webp'), 'utf8'), 'preserve uploaded cover');
  assert.equal(fs.readFileSync(path.join(repo, 'api/backup/db/customer.bson'), 'utf8'), 'preserve database backup');
  assert.equal(fs.readFileSync(path.join(repo, 'other-app-file'), 'utf8'), 'preserve deletion');
  assert.equal(git('rev-parse', 'HEAD'), base); assert.equal(git('rev-parse', 'refs/amolbooks/deployed'), base);
  assert.equal(run().status, 0);
  assert.equal(fs.readFileSync(path.join(repo, 'api/src/main.ts'), 'utf8'), installed);
  assert.ok(fs.readdirSync(path.join(work, 'code-snapshots')).length);
  write('api/src/main.ts', 'unknown loader'); assert.notEqual(run(['--dry-run']).status, 0);
  assert.equal(fs.readFileSync(path.join(repo, 'api/src/main.ts'), 'utf8'), 'unknown loader');
  assert.notEqual(run(['--force']).status, 0); assert.notEqual(run([], { AMOL_DEPLOY_SCOPE:'typo' }).status, 0);
  console.log('PASS: offers-only dry run/deploy, preserved VPS source/uploads/backups/deletions/release marker, snapshots and unknown-source guards');
} finally { fs.rmSync(work, { recursive:true, force:true }); }
