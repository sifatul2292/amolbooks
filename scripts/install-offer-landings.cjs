const fs = require('node:fs');
const path = require('node:path');

function integrate(source) {
  const match = /const storefrontSnippetFiles = \[([\s\S]*?)\];/.exec(source);
  if (!match) throw Error('Missing snippet loader; refusing to replace source.');
  if (/['"]offers-landing-pages\.html['"]/.test(match[1])) return source;
  return source.replace(match[0], match[0].replace('[', "[\n    'offers-landing-pages.html',"));
}

if (require.main === module) {
  try {
    const [repo, mode = '--check', snapshot] = process.argv.slice(2);
    if (!repo || !['--check', '--apply'].includes(mode) || mode === '--apply' && !snapshot) throw Error('Usage: node install-offer-landings.cjs REPO --check | REPO --apply SNAPSHOT');
    const target = path.join(repo, 'api/src/main.ts');
    const source = fs.readFileSync(target, 'utf8'), output = integrate(source);
    if (mode === '--apply' && source !== output) {
      const backup = path.join(snapshot, 'api/src/main.ts');
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
      const temporary = target + '.offer-landings-' + process.pid + '.tmp';
      try {
        fs.writeFileSync(temporary, output, { flag:'wx', mode:fs.statSync(target).mode });
        fs.renameSync(temporary, target);
      } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
      console.log('Integrated offers snippet; original main.ts: ' + backup);
    } else console.log(source === output ? 'Offers snippet already integrated.' : 'Offers source preflight passed; no writes.');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { integrate };
