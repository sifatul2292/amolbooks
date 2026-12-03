#!/usr/bin/env bash
# Run on the production VPS as root after the Sunday safe pull.
set -euo pipefail
umask 077
case "${1:-}" in
  ""|--resume) ;;
  *) echo 'Usage: sudo bash scripts/install-backups.sh [--resume]' >&2; exit 2 ;;
esac
if [ "$#" -gt 1 ]; then
  echo 'Usage: sudo bash scripts/install-backups.sh [--resume]' >&2
  exit 2
fi

if [ "${EUID}" -ne 0 ]; then
  echo 'Run: sudo bash scripts/install-backups.sh' >&2
  exit 1
fi
if [ ! -d /run/systemd/system ] || ! command -v apt-get >/dev/null; then
  echo 'This installer requires an Ubuntu/Debian VPS running systemd.' >&2
  exit 1
fi
if [ ! -t 0 ]; then
  echo 'Run from an interactive terminal; credential prompts must remain private.' >&2
  exit 1
fi
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
write_backup_timer() {
  cat > /etc/systemd/system/amolbooks-backup.timer <<'UNIT'
[Unit]
Description=Daily Amolbooks backups

[Timer]
OnCalendar=*-*-* 03:30:00 Asia/Dhaka
Persistent=true
Unit=amolbooks-backup.service

[Install]
WantedBy=timers.target
UNIT
}
if systemctl is-enabled --quiet amolbooks-backup.timer 2>/dev/null; then
  install -o root -g root -m 700 "$SCRIPT_DIR/amolbooks-backup.py" /usr/local/lib/amolbooks-backup/amolbooks-backup.py
  write_backup_timer
  systemd-analyze verify /etc/systemd/system/amolbooks-backup.timer
  systemctl daemon-reload
  systemctl restart amolbooks-backup.timer
  echo 'Updated to daily backups at 03:30 Asia/Dhaka; credentials/password retained and any running backup continues.'
  echo 'If external monitoring is configured, set its expected period to 24 hours.'
  systemctl list-timers 'amolbooks-backup*' --no-pager
  if [ "${1:-}" = "--resume" ]; then
    /usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py retry-retention
    /usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py verify
  else
    echo 'Taking one fresh backup before applying the seven-day-only retention policy.'
    /usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py run
  fi
  /usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py status
  exit 0
fi
if [ ! -x /usr/bin/python3 ] || ! command -v mongodump >/dev/null; then
  echo 'Install Python 3.9+ and the official MongoDB Database Tools before continuing.' >&2
  exit 1
fi
/usr/bin/python3 -c 'import sys; assert sys.version_info >= (3, 9), "Python 3.9+ required"'
if ! command -v restic >/dev/null; then
  apt-get update
  # Defer needrestart service restarts during this package install only.
  NEEDRESTART_MODE=l DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends restic ca-certificates
fi

install -d -o root -g root -m 700 /etc/amolbooks-backup /var/lib/amolbooks-backup /usr/local/lib/amolbooks-backup
install -o root -g root -m 700 "$SCRIPT_DIR/amolbooks-backup.py" /usr/local/lib/amolbooks-backup/amolbooks-backup.py
BACKUP=/usr/local/lib/amolbooks-backup/amolbooks-backup.py

echo 'Setting up encrypted backups for amolbooks-backups-shohan-2026.'
echo 'Keep the encryption password outside the VPS; losing it prevents recovery.'
echo 'The live logical MongoDB dump does not stop the site. Writes during export can span different times.'
/usr/bin/python3 "$BACKUP" configure

# Do not enable timers until an actual upload and database-file read-back succeed.
if [ "${1:-}" = "--resume" ]; then
  /usr/bin/python3 "$BACKUP" retry-retention
else
  /usr/bin/python3 "$BACKUP" init
  /usr/bin/python3 "$BACKUP" run
fi
/usr/bin/python3 "$BACKUP" verify

cat > /etc/systemd/system/amolbooks-backup.service <<'UNIT'
[Unit]
Description=Encrypted off-server Amolbooks backup
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=root
UMask=0077
ExecStart=/usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py run
TimeoutStartSec=6h
Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=7
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
UNIT

write_backup_timer

cat > /etc/systemd/system/amolbooks-backup-maintenance.service <<'UNIT'
[Unit]
Description=Amolbooks backup cleanup and integrity checks
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=root
UMask=0077
ExecStart=/usr/bin/python3 /usr/local/lib/amolbooks-backup/amolbooks-backup.py maintain
TimeoutStartSec=6h
Nice=15
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
UNIT

cat > /etc/systemd/system/amolbooks-backup-maintenance.timer <<'UNIT'
[Unit]
Description=Weekly Amolbooks backup maintenance

[Timer]
OnCalendar=Sun *-*-* 04:30:00 Asia/Dhaka
Persistent=true
RandomizedDelaySec=600
Unit=amolbooks-backup-maintenance.service

[Install]
WantedBy=timers.target
UNIT

systemd-analyze verify /etc/systemd/system/amolbooks-backup.service /etc/systemd/system/amolbooks-backup.timer /etc/systemd/system/amolbooks-backup-maintenance.service /etc/systemd/system/amolbooks-backup-maintenance.timer
systemctl daemon-reload
systemctl enable --now amolbooks-backup.timer amolbooks-backup-maintenance.timer
systemctl list-timers 'amolbooks-backup*' --no-pager
/usr/bin/python3 "$BACKUP" status
echo 'Installed: first upload/read-back passed; daily backups at 03:30 Asia/Dhaka retain only the last seven days.'
echo 'Optional external alerts require a Healthchecks URL. Status above states whether it is configured.'
