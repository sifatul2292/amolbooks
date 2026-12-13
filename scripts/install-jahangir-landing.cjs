const fs = require('node:fs');
const path = require('node:path');

const snippet = 'collection-jahangir-polish.html';
const route = '/api/storefront-assets/abdullah-jahangir';
const mediaRoute = `  app.use(
    '${route}',
    express.static(
      join(__dirname, '../..', 'storefront-assets/abdullah-jahangir'),
      { index: false, dotfiles: 'deny', maxAge: '1y', immutable: true }
    )
  );

`;

function integrate(source) {
  const match = /const storefrontSnippetFiles = \[([\s\S]*?)\];/.exec(source);
  if (!match) throw Error('Missing storefrontSnippetFiles loader; refusing to replace production source.');
  let output = source;
  if (!match[1].includes(`'${snippet}'`) && !match[1].includes(`"${snippet}"`)) {
    output = output.replace(match[0], match[0].replace('[', `[\n    '${snippet}',`));
  }
  if (!output.includes(`'${route}'`) && !output.includes(`"${route}"`)) {
    const anchor = "  app.use(\n    '/upload/static',";
    if (output.split(anchor).length !== 2) {
      throw Error('Missing or ambiguous static-route anchor; refusing to replace production source.');
    }
    output = output.replace(anchor, mediaRoute + anchor);
  }
  return output;
}

if (require.main === module) {
  try {
    const [repo, mode = '--check', snapshot] = process.argv.slice(2);
    if (!repo || !['--check', '--apply'].includes(mode) || (mode === '--apply' && !snapshot)) {
      throw Error('Usage: node install-jahangir-landing.cjs REPO --check | REPO --apply SNAPSHOT_DIR');
    }
    const main = path.join(repo, 'api/src/main.ts');
    const source = fs.readFileSync(main, 'utf8');
    const output = integrate(source);
    if (mode === '--apply' && output !== source) {
      const backup = path.join(snapshot, 'api/src/main.ts');
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(main, backup, fs.constants.COPYFILE_EXCL);
      const temporary = `${main}.jahangir-${process.pid}.tmp`;
      try {
        fs.writeFileSync(temporary, output, { flag: 'wx', mode: fs.statSync(main).mode });
        fs.renameSync(temporary, main);
      } finally {
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
      }
      console.log(`[jahangir] Integrated route and snippet; original main.ts saved at ${backup}`);
    } else {
      console.log(output === source ? '[jahangir] Route and snippet are already integrated.' : '[jahangir] Source integration preflight passed; no files changed.');
    }
  } catch (error) {
    console.error(`[jahangir] ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { integrate };
