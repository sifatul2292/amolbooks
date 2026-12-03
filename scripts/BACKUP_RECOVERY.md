# Amolbooks automated Backblaze backup

Prepared for the owner's private bucket `amolbooks-backups-shohan-2026` at `s3.us-east-005.backblazeb2.com`.
The full encrypted Restic repository lives under the bucket prefix `amolbooks/`.

## One-time Backblaze setup

1. Keep this dedicated bucket **Private**.
2. Open **Application Keys → Add a New Application Key**. Name it `amolbooks-vps-backup`.
3. Restrict it to `amolbooks-backups-shohan-2026`. Select **Read and Write** and enable **Allow List All Bucket Names** for S3 compatibility. Leave the file-prefix restriction empty. The key needs list/read/write/delete access for Restic locks and retention, but no account-wide write access.
4. Save `keyID` and `applicationKey` in your password manager; the secret is only displayed when created. Enter them directly in the installer's hidden VPS prompts, never in chat, Git, command arguments or a screenshot.
5. Choose a separate encryption password (at least 16 characters). Save it **outside the VPS**, along with account/2FA recovery access. Backblaze cannot recover the encrypted backups if this password is lost.

Do not add an age-based rule deleting current objects after seven days: old Restic chunks can still be needed by recent snapshots. Configure the bucket lifecycle to retain current objects and remove hidden/noncurrent versions after one day; otherwise deleted versions can keep incurring storage charges after Restic prunes them. The console's **Keep only the last version of the file** policy provides this behavior. Keep Object Lock/default retention unchanged during initial setup; blanket retention can prevent Restic from removing its temporary locks. This setup protects against server/disk loss, but its server-held write/delete key is not ransomware-proof or immutable storage.

Sources: [Backblaze S3 application keys](https://www.backblaze.com/docs/cloud-storage-s3-compatible-app-keys), [Restic S3-compatible repositories](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html), [Backblaze lifecycle rules](https://www.backblaze.com/docs/cloud-storage-lifecycle-rules).

## Install on the VPS

Requires a systemd-based Ubuntu/Debian server, Python 3.9+ and the official MongoDB Database Tools (`mongodump`). The installer uses the OS package repository to install Restic if missing. That one package command sets NEEDRESTART_MODE=l and DEBIAN_FRONTEND=noninteractive, deferring service restarts without changing the server-wide update policy. If an older installer displays “Which services should be restarted?”, clear every selected service (including MongoDB/nginx), then choose OK. Review pending library restarts during a maintenance window after verifying backups. It does not replace Node/MongoDB, restart the site, change MongoDB settings, stop orders or run an application migration.

```bash
cd /home/amolbooks
AMOL_DEPLOY_BRANCH=codex/rollback-sunday-20260927 bash scripts/vps-safe-pull.sh
sudo bash scripts/install-backups.sh
```

The interactive installer asks for the two B2 credentials and your new encryption password. It reads database credentials from the existing production `api/.env`, checks `PRODUCTION_BUILD=true`, and uses the configured DB name/port/authSource on localhost. It refuses to guess a database or upload an empty dump. Configuration is root-only at `/etc/amolbooks-backup/config.json`; it is never committed or printed.

The first run initializes the repository, makes a real off-server backup, checks the repository and restores the exported MongoDB files into a disposable local directory to compare all checksums. Only after those pass are the timers enabled. This read-back does **not** write to the live database, and is not a complete fresh-server disaster-recovery drill.

Rerunning the installer while the timer is enabled updates the runner and daily schedule, preserves the existing configuration/password and restarts only the timer. Any running backup continues. The installer then takes one fresh backup to apply seven-day retention safely before deleting older recovery points. It never silently generates a different encryption key. If previously using hourly monitoring, update the external check to expect one backup every 24 hours.

## Repair a failed S3 connection

If setup failed with `Malformed Access Key Id` and the saved credentials authenticate as a master/account key, run `sudo python3 scripts/repair-backups.py` from `/home/amolbooks` after the Sunday safe pull. The repair authenticates through Backblaze's native API and creates a standard application key restricted to this bucket directly from the API response, avoiding manual copying of master credentials into S3 settings. A saved standard key is tested without replacement. It never changes the encryption password, bucket, prefix or region. It opens/initializes the encrypted repository and reads its config before saving credentials; an existing repository with a different password is never overwritten. Failed verification leaves the original configuration intact and attempts to revoke only the newly created unused application key. On replacement, a root-only `config.before-s3-repair.json` preserves the old config. No credentials are printed. The script then runs the normal installer, which performs the first upload/read-back before enabling the daily timers. Until that succeeds, backups are not confirmed active.

## Resume after an uploaded backup fails during retention

If the failure phase is `retention`, the uploader already returned a completed snapshot and recorded its ID and `last_backup_at`. This is separate from a failed upload. After the Sunday safe pull, run `sudo bash scripts/install-backups.sh --resume`. It confirms the recorded snapshot still exists among this host/tag's snapshots and is less than 48 hours old, retries seven-day retention, performs the full repository/MongoDB read-back verification, and then enables timers on a fresh installation. It does not dump the database or upload another full backup. Missing/stale snapshots are rejected; use normal installation to create a fresh snapshot in that case. A cleanup failure prints the redacted Restic error and stops before enabling timers. Retention with pruning is disk monitored. Stage names print immediately and update root-only status so an earlier failure does not masquerade as the current operation. A newly recorded upload is not fully verified until read-back succeeds.

## Coverage and schedule

- **Daily at 03:30 Asia/Dhaka (Bangladesh time):** a database-specific logical BSON dump, all `api/upload` content (including custom static pages), deployed application/source files and compiled UI/admin, `.env`, nginx/TLS/MongoDB/service/cron configuration and saved PM2 process dumps where present. Symlinked uploads/build targets are included explicitly. A missed run is caught up when the server returns. Data created since the last successful backup is not yet protected; a daily schedule can leave roughly a day's changes at risk.
- Metadata records database name, collection-file hashes, tool versions, app path and available Git HEAD. Actual deployed files are backed up even when different from Git HEAD.
- Dependencies, Git internals, npm/Node caches, temporary/output directories, old backup/snapshot copies, logs, shell history and personal SSH/AWS credentials are excluded. Install the matching runtime/dependencies again during recovery; never copy Mac `node_modules` to the VPS.
- Keep recovery points only within a **rolling seven-day window**, measured from each new successful backup. No hourly, weekly or monthly archival retention rules remain. Using an age window avoids keeping an older point just because fewer than seven daily runs succeeded. After the fresh upload, expired points and their unreferenced data are pruned. Files still needed by a current recovery point remain, regardless of their original age. B2 hidden versions can remain briefly according to its bucket lifecycle policy.
- **Sunday 04:30 Asia/Dhaka:** prune data no retained snapshot needs, followed by a rotating quarter-of-repository data check. Pruning is skipped when no backup succeeded in the previous 48 hours. Runs share a local lock. Failed/partial uploads never trigger retention.
- Last-run/last-success/verification status is stored in `/var/lib/amolbooks-backup/status.json`. Errors are nonzero exits; sensitive tool output is not copied into logs.
- A free-space monitor stops dump/upload/read-back/maintenance processes below a 1 GiB reserve to reduce the risk of filling the live server's disk. Database exports use one collection worker to limit load. The first run needs space for both a logical dump and its read-back copy.

### Database consistency limit

This first setup takes **live logical dumps without stopping the website**. MongoDB writes during an export can result in different collections reflecting different instants. It is useful for disaster recovery but is not a transaction-consistent point-in-time backup or continuous replication.

Strict point-in-time guarantees need a topology/permissions review and an oplog-capable full replica-set backup or a coordinated maintenance window. `mongodump --oplog` cannot be added to this database-specific dump; MongoDB disallows combining it with `--db`. No production write pause, database lock, replica-set conversion or database restart is performed by these scripts. [MongoDB consistency requirements](https://www.mongodb.com/docs/database-tools/mongodump/#--oplog)

## Optional external failure alerts

Local logs cannot alert you if the entire VPS disappears. For independent alerts, create a Healthchecks.io check named `Amolbooks backup`, with a 24-hour period and a two-hour grace period, and configure its email notification integration. Enter its secret `https://hc-ping.com/...` URL in the installer's optional hidden prompt. Only start/success/failure signals are sent; no files, logs, customer details or credentials are transmitted to the monitoring service. [Healthchecks documentation](https://healthchecks.io/docs/)

Skipping the URL still enables backups, but **external alerts are not configured**. To add it later, use `sudoedit /etc/amolbooks-backup/config.json` and set `healthcheck_url` to the check's HTTPS ping URL, then run a manual backup. Monitoring outages do not prevent backups.

## Check it after installation

```bash
sudo systemctl list-timers 'amolbooks-backup*' --no-pager
sudo python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py status
sudo journalctl -u amolbooks-backup.service -n 30 --no-pager
# Manual backup/read-back check:
sudo python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py run
sudo python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py verify
```

Success means a recent `last_backup_at`, snapshot ID and `ok: true`; the first install also has `last_verified_at`. Check `monitoring_enabled` separately. Missing/old success timestamps or nonzero job exits need attention. An enabled timer alone does not prove a successful backup. Backblaze's bucket Usage shows billable storage; no $1 monthly cost is guaranteed.

## Restore after total server loss

Perform a full restore drill on a **separate VPS**, without connecting live payment/courier/message integrations. Do not test recovery over the running production database.

1. Provision a replacement OS and compatible MongoDB/Database Tools/Node versions, using `recovery.json`, package lockfiles and the saved PM2 configuration. Install Restic.
2. Re-create `/etc/amolbooks-backup/config.json` with the same repository/password, your private B2 credentials and the normal app/state paths. Set permissions to 600. A replacement scoped B2 key can read the existing repository; the original Restic encryption password is indispensable.
3. As root, read credentials into the Restic process environment using the commands below. The secret values never appear in command arguments. Choose an explicit snapshot ID from the list.

```bash
sudo python3 - <<'PY'
import json, os, subprocess
config = json.load(open('/etc/amolbooks-backup/config.json'))
env = dict(os.environ, RESTIC_REPOSITORY=config['repository'], RESTIC_PASSWORD=config['password'],
           AWS_ACCESS_KEY_ID=config['key_id'], AWS_SECRET_ACCESS_KEY=config['application_key'],
           AWS_DEFAULT_REGION='us-east-005')
subprocess.run(['restic', 'snapshots', '--host', 'amolbooks-production', '--tag', 'amolbooks-site'], env=env, check=True)
PY
```

4. Use the same environment-loading code, replacing the `subprocess.run` arguments with `['restic', 'restore', '<chosen-snapshot-id>', '--target', '/srv/amolbooks-recovery']`. Restored files retain their original absolute path **under that target**; nothing overwrites production paths automatically.
5. Read `/srv/amolbooks-recovery/var/lib/amolbooks-backup/staging/metadata/mongo-manifest.json`. The BSON dump is alongside it at `../mongodb/<database-name>/`. Recreate the MongoDB login from the recovered `.env`; database-specific dumps do not include MongoDB's separate admin user accounts. Restore into an empty, isolated database using `mongorestore`, matching the source MongoDB major/feature-compatibility version. Use a root-only `--config` credential file; do not put DB passwords in command arguments. No `--drop` is required for an empty recovery database.
6. Copy the application and whole upload tree from `/srv/amolbooks-recovery/home/amolbooks/` to the replacement application directory, restore the reviewed server configuration and file ownership, and install dependencies using `npm install --legacy-peer-deps`. Preserve the restored compiled storefront/admin: their Angular source is not in this repository. Rebuild only the API as needed. Inspect PM2 dump paths/runtime versions before starting it.
7. Verify product/order/customer counts, stock, prices, admin login, image/PDF access and nginx/TLS configuration. Keep external order/payment/courier jobs disabled during the drill. Change DNS and reconnect integrations only after the replacement is ready. GTM/DNS-provider account access remains external and must be retained separately; these scripts do not export cloud account settings.

Never run `git reset --hard`, `git clean` or `git stash -u` over recovered uploads. Server-local snapshots and the GitHub repository are additional recovery material, not replacements for the encrypted off-server backups.

## Local verification

```bash
python3 scripts/check-backups.py
bash -n scripts/install-backups.sh
```

The check uses a local Restic repository and uniquely named disposable MongoDB fixture databases. It restores actual BSON into a separate fixture DB and compares sample products/orders, image/PDF/static-page hashes and `.env`; validates failed/partial-backup retention guards, exclusions, private credentials, optional monitoring and timer ordering. It does not contact Backblaze, install services, read production customer data or send notifications.
