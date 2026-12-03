#!/usr/bin/env python3
"""Encrypted Amolbooks backups. Credentials stay in a root-only JSON file."""
import argparse
import contextlib
import datetime as dt
import fcntl
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request

BUCKET = "amolbooks-backups-shohan-2026"
ENDPOINT = "s3.us-east-005.backblazeb2.com"
HOST = "amolbooks-production"
TAG = "amolbooks-site"
CONFIG = Path("/etc/amolbooks-backup/config.json")
EXTRAS = ["/etc/nginx", "/etc/letsencrypt", "/etc/mongod.conf", "/etc/systemd/system",
          "/etc/crontab", "/etc/cron.d", "/etc/os-release",
          "/home/amolbooks/.pm2/dump.pm2", "/root/.pm2/dump.pm2"]


def now():
    return dt.datetime.now(dt.timezone.utc).isoformat()


def snapshot_time(value):
    # Restic uses variable-length RFC3339 fractions; Python 3.9 accepts only 3/6 digits.
    match = re.fullmatch(r"(.+T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})", value)
    if not match:
        raise RuntimeError("Invalid snapshot timestamp")
    fraction = (match[2] or "").ljust(6, "0")[:6]
    zone = "+00:00" if match[3] == "Z" else match[3]
    return dt.datetime.fromisoformat(match[1] + "." + fraction + zone)


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    temporary = path.with_name(path.name + ".tmp")
    with open(temporary, "w", opener=lambda name, flags: os.open(name, flags, 0o600)) as handle:
        json.dump(value, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    os.chmod(temporary, 0o600)
    temporary.replace(path)


def read_config(path):
    if path.stat().st_mode & 0o077:
        raise RuntimeError("Backup config must have permissions 600")
    config = json.loads(path.read_text())
    for key in ("repository", "password", "app_dir", "state_dir"):
        if not isinstance(config.get(key), str) or not config[key].strip():
            raise RuntimeError("Missing backup setting: " + key)
    app, state = Path(config["app_dir"]), Path(config["state_dir"])
    if not app.is_absolute() or not state.is_absolute() or state == Path("/") or state == app:
        raise RuntimeError("Unsafe application or staging path")
    if state.is_symlink():
        raise RuntimeError("Backup state directory must not be a symlink")
    ping = config.get("healthcheck_url", "")
    if ping:
        url = urllib.parse.urlsplit(ping)
        if url.scheme != "https" or url.hostname != "hc-ping.com" or url.query or url.fragment or url.username:
            raise RuntimeError("Use the HTTPS hc-ping.com URL from your Healthchecks check")
    return config


def mongo_settings(app):
    # Parse dotenv as data; never execute production .env as shell code.
    env = {}
    for line in (app / "api/.env").read_text().splitlines():
        match = re.match(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$", line)
        if match:
            value = match[2]
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            else:
                value = re.sub(r"\s+#.*$", "", value).strip()
            env[match[1]] = value
    if env.get("PRODUCTION_BUILD", "").lower() != "true":
        raise RuntimeError("PRODUCTION_BUILD must be true; refusing to back up a guessed database")
    for key in ("DB_USERNAME", "DB_PASSWORD", "DB_PORT", "DB_NAME", "AUTH_SOURCE"):
        if not env.get(key):
            raise RuntimeError("Missing production database setting: " + key)
    if not env["DB_PORT"].isdigit() or not 1 <= int(env["DB_PORT"]) <= 65535:
        raise RuntimeError("Invalid production MongoDB port")
    quote = lambda value: urllib.parse.quote(value, safe="")
    uri = "mongodb://{}@127.0.0.1:{}/{}?authSource={}".format(
        quote(env["DB_USERNAME"]), env["DB_PORT"], quote(env["DB_NAME"]), quote(env["AUTH_SOURCE"]))
    return {"uri": uri, "password": env["DB_PASSWORD"]}, env["DB_NAME"]


class Backup:
    def __init__(self, config):
        self.config = config
        self.app = Path(config["app_dir"])
        self.state = Path(config["state_dir"])
        self.state.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chmod(self.state, 0o700)
        self.staging = self.state / "staging"
        self.stage = "starting"

    @contextlib.contextmanager
    def lock(self):
        with (self.state / "job.lock").open("a") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX)
            yield

    def execute(self, command, *, env=None, watch_disk=False):
        if watch_disk:
            # A transient dump/restore must not fill the same disk the live shop needs.
            if shutil.disk_usage(self.state).free < 1024 ** 3:
                raise RuntimeError("Less than 1 GiB free; backup stopped to protect the server")
            with tempfile.TemporaryFile(mode="w+", dir=self.state) as log:
                process = subprocess.Popen(command, env=env, stdout=log, stderr=log, text=True)
                deadline = time.monotonic() + 7200
                try:
                    while process.poll() is None:
                        if time.monotonic() > deadline or shutil.disk_usage(self.state).free < 1024 ** 3:
                            raise RuntimeError("Backup stopped: timeout or low free disk space")
                        time.sleep(0.25)
                finally:
                    if process.poll() is None:
                        process.kill()
                        process.wait()
                log.seek(0)
                result = subprocess.CompletedProcess(command, process.returncode, log.read())
        else:
            result = subprocess.run(command, env=env, capture_output=True, text=True, timeout=7200)
        if result.returncode:
            name = Path(command[0]).name
            action = name + (" " + command[1] if name == "restic" and len(command) > 1 else "")
            message = "{} failed (exit {}); phase {}.".format(action, result.returncode, self.stage)
            if self.stage == "retention":
                message += " Upload completed, but retention did not finish; restore verification is still required."
            if name == "restic":
                # Provider errors are useful, but never expose saved credentials or DB passwords.
                secrets = [self.config.get(key, "") for key in ("password", "key_id", "application_key")]
                try:
                    secrets.append(mongo_settings(self.app)[0]["password"])
                except Exception:
                    pass
                detail = (result.stdout or "") + (result.stderr or "")
                for secret in sorted(filter(None, secrets), key=len, reverse=True):
                    detail = detail.replace(secret, "[REDACTED]")
                message += "\n" + detail[-2000:]
            raise RuntimeError(message)
        return result.stdout

    def restic(self, *arguments):
        env = {key: value for key, value in os.environ.items()
               if not key.startswith(("RESTIC_", "AWS_"))}
        env.update(RESTIC_REPOSITORY=self.config["repository"], RESTIC_PASSWORD=self.config["password"],
                   RESTIC_CACHE_DIR=str(self.state / "cache"), AWS_DEFAULT_REGION="us-east-005")
        if self.config.get("key_id"):
            env["AWS_ACCESS_KEY_ID"] = self.config["key_id"]
            env["AWS_SECRET_ACCESS_KEY"] = self.config["application_key"]
        watched = arguments[0] in ("backup", "restore", "prune", "check") or (arguments[0] == "forget" and "--prune" in arguments)
        return self.execute(["restic", *arguments], env=env, watch_disk=watched)

    def status(self, **updates):
        path = self.state / "status.json"
        previous = json.loads(path.read_text()) if path.exists() else {}
        previous.update(updates)
        write_json(path, previous)

    def set_stage(self, stage):
        self.stage = stage
        self.status(phase=stage, last_run_at=now(), error=None)
        print(stage + "...", flush=True)

    def notify(self, suffix=""):
        url = self.config.get("healthcheck_url", "")
        if not url:
            return
        try:
            with urllib.request.urlopen(url.rstrip("/") + suffix, timeout=15) as response:
                if response.status != 200:
                    raise RuntimeError("Heartbeat was rejected")
        except Exception:
            # Monitoring outages must never stop the backup itself.
            print("Warning: external backup heartbeat failed", file=sys.stderr)
            return False
        return True

    def dump_database(self):
        self.set_stage("MongoDB dump")
        settings, database = mongo_settings(self.app)
        self.staging.mkdir(parents=True, exist_ok=True, mode=0o700)
        destination = self.staging / "mongodb"
        # Delete only our previous transient dump; never touch the live DB or uploads.
        if destination.is_symlink():
            raise RuntimeError("Refusing a symlink at the dump destination")
        if destination.exists():
            shutil.rmtree(destination)
        with tempfile.TemporaryDirectory(prefix="mongo-config-", dir=self.state) as temp:
            credentials = Path(temp) / "mongodump.json"
            write_json(credentials, settings)
            self.execute(["mongodump", "--config", str(credentials), "--numParallelCollections=1", "--out", str(destination)], watch_disk=True)
        files = sorted(destination.rglob("*.bson"))
        if not files:
            raise RuntimeError("MongoDB dump contains no BSON collections; refusing an empty backup")
        manifest = {"created_at": now(), "database": database,
                    "consistency": "live logical dump; writes during export can span different times",
                    "files": {str(path.relative_to(destination)): checksum(path)
                              for path in destination.rglob("*") if path.is_file()}}
        metadata = self.staging / "metadata"
        metadata.mkdir(exist_ok=True, mode=0o700)
        for old in metadata.iterdir():
            if old.is_file():
                old.unlink()
        write_json(metadata / "mongo-manifest.json", manifest)
        versions = {"created_at": now(), "app_dir": str(self.app), "python": sys.version,
                    "restic": self.execute(["restic", "version"]).strip(),
                    "mongodump": self.execute(["mongodump", "--version"]).strip(),
                    "restore": "See scripts/BACKUP_RECOVERY.md in the application backup"}
        write_json(metadata / "recovery.json", versions)
        # Only an exact deployed commit id is collected; no git config/remotes or credentials.
        if (self.app / ".git").exists() and shutil.which("git"):
            result = subprocess.run(["git", "-C", str(self.app), "rev-parse", "HEAD"], capture_output=True, text=True)
            if result.returncode == 0:
                versions["git_head"] = result.stdout.strip()
                write_json(metadata / "recovery.json", versions)

    def paths_and_excludes(self):
        required_paths = (self.app / "api/upload", self.app / "api/.env", self.app / "ui/dist", self.app / "admin/dist")
        for required in required_paths:
            if not required.exists():
                raise RuntimeError("Required recovery path missing: " + str(required))
        paths = [str(self.app), str(self.staging)]
        # Restic preserves symlinks; include mounted upload/build targets explicitly too.
        paths += [str(path.resolve()) for path in required_paths if path.resolve() != path.absolute()]
        paths += [path for path in self.config.get("extra_paths", EXTRAS) if Path(path).exists()]
        excluded = [".git", "api/node_modules", "node_modules", "ui/node_modules", "admin/node_modules",
                    "api/backup", "tmp", "output", "upload-snapshots", "source-snapshots", "code-snapshots",
                    ".ssh", ".aws", ".npm", ".nvm", ".cache", ".bash_history", ".zsh_history",
                    ".pm2/logs", ".pm2/pids", ".pm2/pm2.log"]
        return paths, [str(self.app / value) for value in excluded]

    def run(self):
        self.notify("/start")
        self.paths_and_excludes()
        self.dump_database()
        paths, excludes = self.paths_and_excludes()
        self.set_stage("encrypted upload")
        args = ["backup", "--json", "--host", HOST, "--tag", TAG]
        for path in excludes:
            args += ["--exclude", path]
        args += paths
        output = self.restic(*args)
        summaries = [json.loads(line) for line in output.splitlines() if line.startswith("{")]
        snapshot = next((row.get("snapshot_id") for row in reversed(summaries) if row.get("snapshot_id")), None)
        if not snapshot:
            raise RuntimeError("No completed snapshot id returned; backup is not marked successful")
        self.status(last_backup_at=now(), snapshot=snapshot)
        print("Backup completed and uploaded. Snapshot:", snapshot, flush=True)
        self.apply_retention()
        notified = self.notify()
        self.status(ok=True, last_run_at=now(), error=None, phase="complete",
                    monitoring_enabled=bool(self.config.get("healthcheck_url")), monitoring_ok=notified)

    def apply_retention(self):
        self.set_stage("retention")
        self.restic("forget", "--host", HOST, "--tag", TAG, "--group-by", "host,tags",
                    "--keep-within", "7d", "--prune")
        self.status(last_retention_at=now())
        print("Seven-day retention completed.", flush=True)

    def retry_retention(self):
        path = self.state / "status.json"
        if not path.exists():
            raise RuntimeError("No uploaded snapshot recorded; run the installer without --resume")
        status = json.loads(path.read_text())
        allowed_phases = ("retention", "retention complete", "complete", "locating uploaded snapshot",
                          "repository integrity check", "read-back verification", "verification complete")
        if status.get("phase") not in allowed_phases:
            raise RuntimeError("Last operation did not reach a completed upload; run the installer without --resume")
        recorded = status.get("snapshot", "")
        if not re.fullmatch(r"[0-9a-f]{8,64}", recorded):
            raise RuntimeError("No recorded uploaded snapshot; run the installer without --resume")
        self.set_stage("locating uploaded snapshot")
        rows = json.loads(self.restic("snapshots", "--json", "--host", HOST, "--tag", TAG))
        matches = [row for row in rows if row["id"].startswith(recorded)]
        if len(matches) != 1 or (dt.datetime.now(dt.timezone.utc) - snapshot_time(matches[0]["time"])).total_seconds() > 172800:
            raise RuntimeError("Uploaded snapshot missing or older than 48 hours; run the installer without --resume")
        print("Resuming from uploaded snapshot:", matches[0]["id"], flush=True)
        self.apply_retention()
        self.status(ok=True, last_run_at=now(), error=None, phase="retention complete")

    def verify(self):
        self.set_stage("repository integrity check")
        self.restic("check")
        self.set_stage("read-back verification")
        rows = json.loads(self.restic("snapshots", "--json", "--host", HOST, "--tag", TAG, "--latest", "1"))
        if not rows:
            raise RuntimeError("No completed Amolbooks snapshot exists")
        snapshot = max(rows, key=lambda row: snapshot_time(row["time"]))["id"]
        with tempfile.TemporaryDirectory(prefix="restore-check-", dir=self.state) as directory:
            self.restic("restore", snapshot, "--target", directory, "--include", str(self.staging))
            restored = Path(directory) / str(self.staging).lstrip("/")
            manifest = json.loads((restored / "metadata/mongo-manifest.json").read_text())
            for relative, expected in manifest["files"].items():
                path = restored / "mongodb" / relative
                if not path.resolve().is_relative_to(restored.resolve()) or checksum(path) != expected:
                    raise RuntimeError("Restored MongoDB dump checksum mismatch")
        self.status(last_verified_at=now(), verified_snapshot=snapshot, phase="verification complete")
        print("Read-back verified: encrypted repository and all MongoDB dump checksums. Snapshot:", snapshot, flush=True)

    def maintain(self):
        status = json.loads((self.state / "status.json").read_text())
        if (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(status["last_backup_at"])).total_seconds() > 172800:
            raise RuntimeError("No recent successful backup; skipping pruning")
        self.stage = "weekly maintenance"
        self.restic("prune")
        # A rotating quarter per week reads roughly one repository per month, limiting restore traffic.
        quarter = (dt.datetime.now(dt.timezone.utc).isocalendar().week % 4) + 1
        self.restic("check", "--read-data-subset={}/4".format(quarter))
        self.status(last_maintenance_at=now())
        print("Weekly repository cleanup and rotating data check completed")


def configure(path):
    if path.exists():
        read_config(path)
        print("Existing protected configuration retained; credentials were not replaced")
        return
    if not sys.stdin.isatty():
        raise RuntimeError("Configure requires an interactive terminal for hidden credential prompts")
    mongo_settings(Path("/home/amolbooks"))
    print("Bucket:", BUCKET, "Endpoint:", ENDPOINT)
    print("Save your backup encryption password in your password manager; it is required after server loss.")
    key_id = getpass.getpass("Backblaze keyID (hidden): ").strip()
    application_key = getpass.getpass("Backblaze applicationKey (hidden): ").strip()
    password = getpass.getpass("New backup encryption password (at least 16 characters): ")
    if len(password) < 16 or password != getpass.getpass("Confirm backup encryption password: "):
        raise RuntimeError("Encryption passwords differ or are too short")
    if not key_id or not application_key:
        raise RuntimeError("Both Backblaze application credentials are required")
    ping = getpass.getpass("Optional Healthchecks hc-ping.com URL (Enter to skip external alerts): ").strip()
    config = {"repository": "s3:https://{}/{}/amolbooks".format(ENDPOINT, BUCKET),
              "key_id": key_id, "application_key": application_key, "password": password,
              "app_dir": "/home/amolbooks", "state_dir": "/var/lib/amolbooks-backup",
              "healthcheck_url": ping}
    # Validate before storing any credentials.
    with tempfile.TemporaryDirectory() as directory:
        temporary = Path(directory) / "config.json"
        write_json(temporary, config)
        read_config(temporary)
    write_json(path, config)
    print("Saved root-only backup configuration. External alerts:", "configured" if ping else "NOT configured")


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["configure", "init", "run", "verify", "maintain", "status", "retry-retention"])
    parser.add_argument("--config", type=Path, default=CONFIG)
    args = parser.parse_args()
    if args.command == "configure":
        configure(args.config)
        return
    backup = Backup(read_config(args.config))
    if args.command == "status":
        path = backup.state / "status.json"
        print(path.read_text() if path.exists() else "No successful backup recorded")
        return
    with backup.lock():
        try:
            if args.command == "init":
                backup.set_stage("opening encrypted repository")
                # Initialization never replaces an existing repository/password.
                try:
                    backup.restic("cat", "config")
                    print("Existing repository opened successfully")
                except RuntimeError:
                    backup.restic("init")
                    print("Encrypted repository initialized")
            else:
                getattr(backup, args.command.replace("-", "_"))()
        except Exception as error:
            backup.status(ok=False, last_run_at=now(), error=str(error), phase=backup.stage)
            try:
                backup.notify("/fail")
            except Exception:
                pass
            raise


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Never echo arbitrary exception text: failed libraries/paths can contain credentials.
        detail = str(error) if isinstance(error, RuntimeError) else type(error).__name__
        print("Backup failed: " + detail + ". Inspect the root-only status file and command phase.", file=sys.stderr)
        sys.exit(1)
