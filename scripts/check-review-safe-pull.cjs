const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const script = fs.readFileSync(path.join(__dirname, 'vps-safe-pull.sh'), 'utf8');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'review-pull-'));
const repo = path.join(work, 'repo');
fs.mkdirSync(repo);
const git = (...args) => {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};
const write = (file, value) => { const target = path.join(repo, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, value); };
try {
  git('init', '-b', 'main');
  git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  write('api/src/existing.ts', 'old app'); write('api/upload/images/user.jpg', 'precious upload');
  write('api/backup/db/user.bson', 'precious database backup'); write('old-app-file', 'keep');
  git('add', '.'); git('commit', '-m', 'fixture base');
  const base = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/amolbooks/deployed', base);
  git('update-ref', 'refs/heads/codex/rollback-sunday-fixture', base);
  write('api/src/existing.ts', 'new app from unrelated commit');
  fs.unlinkSync(path.join(repo, 'old-app-file'));
  write('api/upload/images/user.jpg', 'bad tracked replacement');
  write('api/backup/db/user.bson', 'bad tracked backup replacement');
  write('api/src/pages/review/review.service.ts', 'review service');
  write('gtm-snippets/review-reliability.html', 'review widget');
  git('add', '-A'); git('commit', '-m', 'fixture review fix plus unrelated changes');
  const target = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/heads/codex/review-submit-fix', target);
  git('checkout', '--detach', base);
  git('remote', 'add', 'origin', repo);
  // VPS-local edits must survive both the preview and real scoped pull.
  write('api/src/existing.ts', 'local app edit');
  const run = (extra = {}, argv = []) => spawnSync('bash', ['-s', '--', ...argv], {
    cwd: repo, input: script, encoding: 'utf8',
    env: { ...process.env, AMOL_REPO_ROOT: repo, AMOL_DEPLOY_BRANCH: 'codex/review-submit-fix', AMOL_DEPLOY_SCOPE: 'review-fix', AMOL_SNAPSHOT_ROOT: work, ...extra },
  });
  const preview = run({}, ['--dry-run']); assert.equal(preview.status, 0, preview.stderr);
  assert.equal(fs.existsSync(path.join(repo, 'api/src/pages/review/review.service.ts')), false);
  const actual = run(); assert.equal(actual.status, 0, actual.stderr);
  assert.equal(fs.readFileSync(path.join(repo, 'api/src/pages/review/review.service.ts'), 'utf8'), 'review service');
  assert.equal(fs.readFileSync(path.join(repo, 'gtm-snippets/review-reliability.html'), 'utf8'), 'review widget');
  assert.equal(fs.readFileSync(path.join(repo, 'api/src/existing.ts'), 'utf8'), 'local app edit');
  assert.equal(fs.readFileSync(path.join(repo, 'api/upload/images/user.jpg'), 'utf8'), 'precious upload');
  assert.equal(fs.readFileSync(path.join(repo, 'api/backup/db/user.bson'), 'utf8'), 'precious database backup');
  assert.equal(fs.readFileSync(path.join(repo, 'old-app-file'), 'utf8'), 'keep');
  assert.equal(git('rev-parse', 'refs/amolbooks/deployed'), base);
  assert.equal(git('rev-parse', 'HEAD'), base, 'pulling review fixes never switches the deployed code revision');
  assert.equal(git('rev-parse', 'refs/heads/codex/rollback-sunday-fixture'), base, 'rollback branches are unchanged');
  assert.ok(fs.readdirSync(path.join(work, 'upload-snapshots')).length);
  assert.notEqual(run({ AMOL_DEPLOY_SCOPE: 'typo' }).status, 0);
  assert.notEqual(run({}, ['--force']).status, 0);
  assert.equal(run().status, 0, 'repeating the scoped pull succeeds');
  console.log('Review safe-pull checks passed: review-only writes, dry run, upload snapshots, preserved local code/backups/deletions/release marker, and invalid-input guards.');
} finally { fs.rmSync(work, { recursive: true, force: true }); }
