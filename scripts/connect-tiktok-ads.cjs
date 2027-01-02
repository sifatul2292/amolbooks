// Connects TikTok ad cost to Profit & Growth. The owner runs this on the server, in the project folder:
//   node scripts/connect-tiktok-ads.cjs
// It turns the one-time code of TikTok into an access token and writes that token and the chosen
// advertiser ID into api/.env. The secret and the token are never shown. Steps: scripts/TIKTOK_ADS.md
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { Writable } = require('node:stream');

const file = path.resolve(process.argv[2] || path.join(__dirname, '../api/.env'));
const base = (process.env.TIKTOK_ADS_API_BASE || 'https://business-api.tiktok.com') + '/open_api/v1.3/';
const say = (line = '') => process.stdout.write(line + '\n');

let hidden = false;
const input = readline.createInterface({
  input: process.stdin, terminal: !!process.stdin.isTTY,
  output: new Writable({ write: (chunk, _, done) => { if (!hidden) process.stdout.write(chunk); done(); } }),
});
input.on('SIGINT', () => { say('\nStopped. Nothing was changed.'); process.exit(1); });
const lines = input[Symbol.asyncIterator]();
async function ask(question, secret) {
  process.stdout.write(question + ' ');
  hidden = !!secret;
  const { value, done } = await lines.next();
  hidden = false;
  if (secret) say();
  if (done) throw new Error('No answer was given.');
  return value.trim();
}

async function tiktok(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) }).catch(() => { throw new Error('TikTok could not be reached. Try again.'); });
  const answer = await response.json().catch(() => ({}));
  if (answer.code !== 0) throw new Error('TikTok said no (' + (answer.code ?? 'HTTP ' + response.status) + '): ' + String(answer.message || 'no reason given').slice(0, 200));
  return answer.data;
}

(async () => {
  if (!fs.existsSync(file)) throw new Error('There is no ' + file + '. Run this on the server, in the project folder.');
  say('Connect TikTok ads to Profit & Growth. Nothing is changed until the last step.\n');
  const app = await ask('1. App ID (TikTok developer portal, My Apps, App Detail):');
  const secret = await ask('2. Secret, on the same page (it stays hidden while you paste):', true);
  const address = await ask('3. The whole address from the browser after you pressed Confirm at TikTok:');
  let code = '';
  try { code = new URL(address).searchParams.get('auth_code') || ''; } catch {}
  if (!/^\d+$/.test(app) || !secret) throw new Error('The App ID or the secret is missing.');
  if (!code) throw new Error('That address has no auth_code in it. Copy the whole address, from https to the end.');

  const made = await tiktok(base + 'oauth2/access_token/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app_id: app, secret, auth_code: code }) });
  const token = String(made?.access_token || ''), ids = (made?.advertiser_ids || []).map(String);
  if (!/^[\w.-]{10,}$/.test(token)) throw new Error('TikTok gave no usable token. Start again from the authorization link.');
  if (!ids.length) throw new Error('This TikTok login has no ads account. Log in with the one that runs the Amolbooks ads.');
  const query = new URLSearchParams({ advertiser_ids: JSON.stringify(ids.slice(0, 100)), fields: '["advertiser_id","name","currency","display_timezone"]' });
  const { list } = await tiktok(base + 'advertiser/info/?' + query, { headers: { 'Access-Token': token } });
  say('\nAds accounts of this login:');
  list.forEach((one, index) => say('  ' + (index + 1) + '. ' + one.name + ' (' + one.advertiser_id + ', ' + one.currency + ', ' + one.display_timezone + ')'));
  const chosen = list[Number(await ask('\n4. The number of the AMOLBOOKS account (never the one of another shop):')) - 1];
  if (!chosen) throw new Error('That number is not in the list.');

  const values = { TIKTOK_ADS_ACCESS_TOKEN: token, TIKTOK_ADS_ADVERTISER_ID: String(chosen.advertiser_id) };
  const before = fs.readFileSync(file, 'utf8');
  const kept = before.split('\n').filter((line) => !/^\s*(export\s+)?TIKTOK_ADS_(ACCESS_TOKEN|ADVERTISER_ID)\s*=/.test(line)).join('\n');
  const after = kept + (kept && !kept.endsWith('\n') ? '\n' : '') + Object.entries(values).map(([key, value]) => key + '=' + value + '\n').join('');
  const { mode, uid, gid } = fs.statSync(file), real = fs.realpathSync(file), fresh = real + '.new';
  fs.writeFileSync(fresh, after, { mode: 0o600 });
  try { fs.chownSync(fresh, uid, gid); } catch {}
  fs.chmodSync(fresh, mode & 0o777);
  fs.renameSync(fresh, real);
  say('\nTIKTOK CONNECTED: ' + chosen.name + ' (' + chosen.advertiser_id + ').');
  say('Now restart the API:  pm2 restart amolbooks-api');
  process.exit(0);
})().catch((error) => { say('\nNOT CONNECTED. ' + error.message); process.exit(1); });
