const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { files } = require('./install-book-discovery.cjs');
const root = path.join(__dirname, '..'), temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'amol-discovery-deploy-'));
function write(repo, name, content) {const target=path.join(repo,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content);}
function git(repo, ...args) {return execFileSync('git',args,{cwd:repo,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();}
function init(repo, branch) {fs.mkdirSync(repo);git(repo,'init','-q','-b',branch);git(repo,'config','user.name','Deployment check');git(repo,'config','user.email','check@example.invalid');}
try {
  const source=path.join(temporary,'source'),server=path.join(temporary,'server');
  init(source,'codex/ai-book-discovery');
  for(const name of [...files,'scripts/vps-safe-pull.sh'])write(source,name,fs.readFileSync(path.join(root,name)));
  git(source,'add','.');git(source,'commit','-qm','Scoped fixture');
  init(server,'production');
  write(server,'.gitignore','api/upload/\ncode-snapshots/\n');
  write(server,'api/src/main.ts',"// NEWER deployed code\n  app.use(storefrontSeoRouting);\nconst storefrontSnippetFiles = ['keep.html'];\n");
  write(server,'api/src/app.module.ts','// NEWER module\nconst imports = [\n    SitemapModule,\n];\n');
  write(server,'api/src/pages/sitemap/sitemap.service.ts','// NEWER catalogue sitemap\n    smStream.end();\n');
  write(server,'api/src/pages/sitemap/storefront-document.service.ts','<a href="${ORIGIN}/offers">অফার</a>\n    const imagePreloads = await this.homepageImagePreloads(path);\n${head}${STOREFRONT_SEO_NAVIGATION}\n');
  write(server,'keep.txt','unrelated live application');
  write(server,'api/upload/images/customer-cover.webp','irreplaceable customer cover');
  git(server,'add','.');git(server,'commit','-qm','Newer production fixture');
  git(server,'remote','add','origin',source);
  const head=git(server,'rev-parse','HEAD');git(server,'update-ref','refs/amolbooks/deployed',head);
  const env={...process.env,AMOL_REPO_ROOT:server,AMOL_SNAPSHOT_ROOT:server,AMOL_DEPLOY_BRANCH:'codex/ai-book-discovery',AMOL_DEPLOY_SCOPE:'ai-discovery'};
  const run=(...args)=>execFileSync('bash',[path.join(root,'scripts/vps-safe-pull.sh'),...args],{env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const before=fs.readFileSync(path.join(server,'api/src/main.ts'),'utf8');
  run('--dry-run');
  assert.equal(fs.readFileSync(path.join(server,'api/src/main.ts'),'utf8'),before);
  assert.ok(!fs.existsSync(path.join(server,'code-snapshots')));
  run();
  assert.equal(git(server,'rev-parse','HEAD'),head);assert.equal(git(server,'rev-parse','refs/amolbooks/deployed'),head);
  const main=fs.readFileSync(path.join(server,'api/src/main.ts'),'utf8');
  assert.ok(main.includes('NEWER deployed code')&&main.includes("'keep.html'")&&main.includes('BookGuidesService'));
  assert.equal(fs.readFileSync(path.join(server,'keep.txt'),'utf8'),'unrelated live application');
  assert.equal(fs.readFileSync(path.join(server,'api/upload/images/customer-cover.webp'),'utf8'),'irreplaceable customer cover');
  const snapshots=fs.readdirSync(path.join(server,'code-snapshots'));assert.equal(snapshots.length,1);
  const backup=path.join(server,'code-snapshots',snapshots[0]);
  assert.equal(fs.readFileSync(path.join(backup,'api/src/main.ts'),'utf8'),before);
  assert.equal(fs.readFileSync(path.join(backup,'runtime/upload/images/customer-cover.webp'),'utf8'),'irreplaceable customer cover');
  assert.ok(fs.readFileSync(path.join(backup,'new-paths.txt'),'utf8').includes('book-guide-page.html'));
  assert.ok(fs.readFileSync(path.join(server,'api/src/pages/sitemap/sitemap.service.ts'),'utf8').includes('NEWER catalogue sitemap'));
  write(server,'api/src/main.ts','Unknown incompatible production source');
  assert.throws(()=>run('--dry-run'));
  assert.equal(fs.readFileSync(path.join(server,'api/src/main.ts'),'utf8'),'Unknown incompatible production source');
  console.log('PASS: scoped safe-pull dry-run, newer source/HEAD/release-marker preservation, upload/source snapshots, new-path rollback manifest and incompatible-source rejection.');
} finally {fs.rmSync(temporary,{recursive:true,force:true});}
