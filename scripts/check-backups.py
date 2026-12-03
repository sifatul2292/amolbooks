#!/usr/bin/env python3
"""Local backup/restore proof. Requires restic, MongoDB tools, local mongod and API dependencies."""
import contextlib
import datetime as dt
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("amol_backup", ROOT / "scripts/amolbooks-backup.py")
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class BackupChecks(unittest.TestCase):
    def test_restic_timestamp_compatibility(self):
        self.assertEqual(backup.snapshot_time('2026-12-03T12:59:32.41249+06:00').microsecond, 412490)
        self.assertEqual(backup.snapshot_time('2026-12-03T12:59:32.123456789Z').microsecond, 123456)
        self.assertGreater(backup.snapshot_time('2026-12-03T10:00:00Z'), backup.snapshot_time('2026-12-03T12:00:00+06:00'))

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="amol-backup-check-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.app = self.root / "app"
        for part in ("api/upload/images", "api/upload/files", "api/upload/static", "ui/dist", "admin/dist", "api/node_modules", ".ssh"):
            (self.app / part).mkdir(parents=True)
        (self.app / "api/upload/images/cover.webp").write_bytes(b"complete cover bytes")
        (self.app / "api/upload/files/sample.pdf").write_bytes(b"%PDF-sample bytes")
        (self.app / "api/upload/static/admin.html").write_text("custom admin page")
        (self.app / "api/node_modules/excluded").write_text("reinstallable dependency")
        (self.app / ".ssh/excluded").write_text("unrelated SSH private material")
        self.env = self.app / "api/.env"
        self.env.write_text("PRODUCTION_BUILD=true\nDB_USERNAME=user@name\nDB_PASSWORD='secret# $literal'\nDB_PORT=27017\nDB_NAME=fixture\nAUTH_SOURCE=admin\n")
        self.config = {"repository": str(self.root / "repository"), "password": "test-password-only-0123456789",
                       "app_dir": str(self.app), "state_dir": str(self.root / "state"), "extra_paths": []}
        self.job = backup.Backup(self.config)

    def test_config_and_mongo_safety(self):
        settings, database = backup.mongo_settings(self.app)
        self.assertEqual(database, "fixture")
        self.assertIn("user%40name@127.0.0.1:27017/fixture", settings["uri"])
        self.assertNotIn("secret", settings["uri"])
        self.assertEqual(settings["password"], "secret# $literal")
        self.env.write_text(self.env.read_text().replace("PRODUCTION_BUILD=true", "PRODUCTION_BUILD=false"))
        with self.assertRaisesRegex(RuntimeError, "PRODUCTION_BUILD"):
            backup.mongo_settings(self.app)
        path = self.root / "config.json"
        backup.write_json(path, self.config)
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        os.chmod(path, 0o644)
        with self.assertRaisesRegex(RuntimeError, "600"):
            backup.read_config(path)

    def test_failures_never_prune_or_leak_credentials(self):
        calls = []
        def restic(*args):
            calls.append(args)
            raise RuntimeError("upload failed")
        with patch.object(self.job, "dump_database"), patch.object(self.job, "restic", side_effect=restic):
            with self.assertRaises(RuntimeError):
                self.job.run()
        self.assertFalse(any(args[0] in ("forget", "prune") for args in calls))
        result = subprocess.CompletedProcess(["restic"], 3, "", "secret# $literal")
        with patch.object(backup.subprocess, "run", return_value=result):
            with self.assertRaises(RuntimeError) as error:
                self.job.execute(["restic", "backup"])
        self.assertNotIn("secret", str(error.exception))
        self.assertIn("exit 3", str(error.exception))
        self.job.config["healthcheck_url"] = "https://hc-ping.com/test"
        with patch.object(backup.urllib.request, "urlopen", side_effect=OSError("offline")), contextlib.redirect_stderr(io.StringIO()):
            self.assertFalse(self.job.notify())
        self.job.status(last_backup_at="2000-01-01T00:00:00+00:00")
        with patch.object(self.job, "restic") as restic:
            with self.assertRaisesRegex(RuntimeError, "recent"):
                self.job.maintain()
            restic.assert_not_called()

    def test_installer_enables_only_after_verified_upload(self):
        script = (ROOT / "scripts/install-backups.sh").read_text()
        self.assertLess(script.index('python3 "$BACKUP" verify'), script.index("systemctl enable --now"))
        self.assertIn("OnCalendar=*-*-* 03:30:00 Asia/Dhaka", script)
        self.assertNotIn("OnCalendar=hourly", script)
        self.assertEqual(script.count("\n  write_backup_timer\n") + script.count("\nwrite_backup_timer\n"), 2, 'Both installed and fresh setups receive the daily timer')
        self.assertIn("systemctl restart amolbooks-backup.timer", script)
        self.assertNotIn("systemctl restart amolbooks-backup.service", script)
        self.assertNotIn("--keep-hourly", (ROOT / "scripts/amolbooks-backup.py").read_text())
        self.assertIn("Persistent=true", script)
        self.assertNotIn("reset --hard", script)
        self.assertNotIn("pm2 restart", script)
        self.assertNotIn("fsyncLock", script)
        self.assertIn("NEEDRESTART_MODE=l DEBIAN_FRONTEND=noninteractive apt-get install", script, 'Package installation must defer service restarts')

    def test_retention_error_preserves_uploaded_snapshot_and_reports_redacted_cause(self):
        snapshot = "a" * 64
        def restic(*args):
            if args[0] == "backup":
                return json.dumps(dict(message_type="summary", snapshot_id=snapshot))
            raise RuntimeError("retention provider error")
        with patch.object(self.job, "dump_database"), patch.object(self.job, "restic", side_effect=restic), contextlib.redirect_stdout(io.StringIO()) as output:
            with self.assertRaisesRegex(RuntimeError, "retention provider error"):
                self.job.run()
        state = json.loads((self.job.state / "status.json").read_text())
        self.assertEqual(state["snapshot"], snapshot)
        self.assertTrue(state["last_backup_at"])
        self.assertEqual(state["phase"], "retention")
        self.assertIn("Backup completed and uploaded", output.getvalue())
        self.config.update(key_id="private-key-id", application_key="private-application-key")
        secrets = [self.config[k] for k in ("password", "key_id", "application_key")] + ["secret# $literal"]
        result = subprocess.CompletedProcess([], 1, "", "AccessDenied: " + " ".join(secrets))
        with patch.object(backup.subprocess, "run", return_value=result):
            with self.assertRaises(RuntimeError) as raised:
                self.job.execute(["restic", "forget"])
        text = str(raised.exception)
        self.assertIn("Upload completed, but retention did not finish", text)
        self.assertIn("AccessDenied", text)
        self.assertNotIn("No retention is run", text)
        self.assertTrue(all(secret not in text for secret in secrets))

    def test_resume_requires_fresh_existing_snapshot_and_never_repeats_upload(self):
        snapshot = "b" * 64
        self.job.status(snapshot=snapshot[:8], last_backup_at=backup.now(), phase="retention")
        def restic(*args):
            if args[0] == "snapshots":
                return json.dumps([dict(id=snapshot, time=backup.now())])
            self.assertEqual(args[0], "forget")
            self.assertIn("7d", args)
            return ""
        with patch.object(self.job, "restic", side_effect=restic) as command, patch.object(self.job, "dump_database") as dump:
            self.job.retry_retention()
        dump.assert_not_called()
        self.assertEqual([call.args[0] for call in command.call_args_list], ["snapshots", "forget"])
        self.assertTrue(json.loads((self.job.state / "status.json").read_text())["last_retention_at"])
        for rows in ([], [dict(id=snapshot, time="2000-01-01T00:00:00Z")], [dict(id="c" * 64, time=backup.now())]):
            with patch.object(self.job, "restic", return_value=json.dumps(rows)) as command:
                with self.assertRaisesRegex(RuntimeError, "missing or older"):
                    self.job.retry_retention()
                self.assertEqual(command.call_count, 1)
        self.job.status(phase="encrypted upload")
        with patch.object(self.job, "restic") as command:
            with self.assertRaisesRegex(RuntimeError, "did not reach a completed upload"):
                self.job.retry_retention()
            command.assert_not_called()

    def test_forget_pruning_is_disk_monitored_and_stage_clears_stale_error(self):
        with patch.object(self.job, "execute", return_value="") as execute:
            self.job.restic("forget", "--prune")
        self.assertTrue(execute.call_args.kwargs["watch_disk"])
        self.job.status(error="previous failure", phase="starting")
        self.job.set_stage("encrypted upload")
        state = json.loads((self.job.state / "status.json").read_text())
        self.assertEqual(state["phase"], "encrypted upload")
        self.assertIsNone(state["error"])

    def test_low_disk_stops_before_starting_dump(self):
        with patch.object(backup.shutil, "disk_usage", return_value=shutil._ntuple_diskusage(100, 99, 1)), patch.object(backup.subprocess, "Popen") as process:
            with self.assertRaisesRegex(RuntimeError, "1 GiB"):
                self.job.execute(["mongodump"], watch_disk=True)
            process.assert_not_called()

    def test_existing_hourly_installation_is_updated_without_new_secrets(self):
        script = (ROOT / "scripts/install-backups.sh").read_text()
        function = re.search(r"write_backup_timer\(\) \{[\s\S]*?\n\}", script)[0]
        branch = re.search(r"if systemctl is-enabled[\s\S]*?\nfi", script)[0]
        units, installed = self.root / "units", self.root / "installed"
        units.mkdir(); installed.mkdir()
        (units / "amolbooks-backup.timer").write_text("OnCalendar=hourly\n")
        credentials = self.root / "existing-config.json"
        backup.write_json(credentials, {"password": "keep-existing-encryption-password"})
        before = credentials.read_bytes()
        code = function + "\n" + branch
        code = code.replace("/etc/systemd/system", str(units)).replace("/usr/local/lib/amolbooks-backup", str(installed)).replace("/usr/bin/python3", "python_stub")
        harness = '''set -euo pipefail
systemctl() { printf '%s\\n' "$*" >> "$CALL_LOG"; }
systemd-analyze() { :; }
python_stub() { printf '%s\\n' "$*" >> "$CALL_LOG"; [[ "$2" == run || "$2" == status || "$2" == retry-retention || "$2" == verify ]]; }
install() { local previous='' last=''; for arg in "$@"; do previous="$last"; last="$arg"; done; cp "$previous" "$last"; }
'''
        log = self.root / "calls"
        subprocess.run(["bash", "-c", harness + code], env=dict(os.environ, SCRIPT_DIR=str(ROOT / "scripts"), CALL_LOG=str(log)), capture_output=True, check=True)
        self.assertEqual(credentials.read_bytes(), before)
        self.assertIn("OnCalendar=*-*-* 03:30:00 Asia/Dhaka", (units / "amolbooks-backup.timer").read_text())
        self.assertEqual((installed / "amolbooks-backup.py").read_bytes(), (ROOT / "scripts/amolbooks-backup.py").read_bytes())
        self.assertIn("restart amolbooks-backup.timer", log.read_text())
        self.assertNotIn("restart amolbooks-backup.service", log.read_text())
        self.assertNotIn("configure", log.read_text())
        self.assertLess(log.read_text().index("amolbooks-backup.py run"), log.read_text().index("amolbooks-backup.py status"), 'An existing installation applies retention only through a fresh successful backup')
        log.write_text("")
        subprocess.run(["bash", "-c", harness + code, "resume-fixture", "--resume"], env=dict(os.environ, SCRIPT_DIR=str(ROOT / "scripts"), CALL_LOG=str(log)), capture_output=True, check=True)
        calls = log.read_text()
        self.assertNotIn("amolbooks-backup.py run", calls)
        self.assertLess(calls.index("amolbooks-backup.py retry-retention"), calls.index("amolbooks-backup.py verify"))
        self.assertEqual(credentials.read_bytes(), before)

    def test_fresh_setup_resume_branch_never_uploads_and_verifies_after_retention(self):
        script = (ROOT / "scripts/install-backups.sh").read_text()
        branch = re.search(r'if \[ "\$\{1:-\}" = "--resume" \]; then\n  /usr/bin/python3 "\$BACKUP" retry-retention[\s\S]*?\nfi\n/usr/bin/python3 "\$BACKUP" verify', script)[0]
        branch = branch.replace('/usr/bin/python3', 'python_stub')
        for fail in (False, True):
            log = self.root / ('resume-failure' if fail else 'resume-success')
            harness = '''set -euo pipefail
BACKUP=fixture-backup
python_stub() { printf '%s\\n' "$2" >> "$CALL_LOG"; if [[ "$FAIL_RETENTION" == 1 && "$2" == retry-retention ]]; then return 1; fi; }
'''
            result = subprocess.run(['bash', '-c', harness + branch, 'fixture', '--resume'], env=dict(os.environ, CALL_LOG=str(log), FAIL_RETENTION='1' if fail else '0'), capture_output=True)
            self.assertEqual(log.read_text().splitlines(), ['retry-retention'] if fail else ['retry-retention', 'verify'])
            self.assertEqual(result.returncode, 1 if fail else 0)

    def test_cli_records_failure_without_secret_output(self):
        self.env.write_text(self.env.read_text().replace("PRODUCTION_BUILD=true", "PRODUCTION_BUILD=false"))
        config = self.root / "config.json"
        backup.write_json(config, self.config)
        result = subprocess.run([os.sys.executable, str(ROOT / "scripts/amolbooks-backup.py"), "run", "--config", str(config)], text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn(self.config["password"], result.stdout + result.stderr)
        self.assertNotIn("secret#", result.stdout + result.stderr)
        status = json.loads((self.job.state / "status.json").read_text())
        self.assertFalse(status["ok"])
        self.assertNotIn("last_backup_at", status)

    def test_mounted_uploads_are_included(self):
        uploads = self.app / "api/upload"
        external = self.root / "mounted-uploads"
        uploads.rename(external)
        uploads.symlink_to(external, target_is_directory=True)
        paths, excludes = self.job.paths_and_excludes()
        self.assertIn(str(external.resolve()), paths)
        self.assertNotIn(str(external.resolve()), excludes)

    def test_real_encrypted_backup_and_mongo_restore(self):
        for name in ("restic", "mongodump", "mongorestore", "node"):
            self.assertIsNotNone(shutil.which(name), "Missing local test dependency: " + name)
        source = "amol_backup_fixture_" + str(os.getpid())
        target = "amol_backup_restore_fixture_" + str(os.getpid())
        self.assertRegex(source, r"^amol_backup_fixture_\d+$")
        self.assertRegex(target, r"^amol_backup_restore_fixture_\d+$")
        js = """
const fs = require('node:fs');
const { MongoClient } = require(process.argv[1]);
const p = JSON.parse(fs.readFileSync(0, 'utf8'));
(async () => {
 const client = await MongoClient.connect('mongodb://127.0.0.1:27017', { serverSelectionTimeoutMS: 3000 });
 try {
  for (const n of [p.source,p.target]) if (!/^amol_backup_(restore_)?fixture_\\d+$/.test(n)) throw new Error('unsafe fixture name');
  if (p.action === 'seed') {
   const db=client.db(p.source);
   await db.command({ createUser:'backup_fixture',pwd:'fixture-password',roles:[{role:'readWrite',db:p.source}] });
   await db.collection('products').insertOne({name:'রবের সাথে আলাপন',quantity:20,salePrice:800,afterDiscountPrice:430});
   await db.collection('orders').insertOne({orderId:'fixture',total:430});
  } else if (p.action === 'check') {
   const a=await client.db(p.source).collection('products').findOne({});
   const b=await client.db(p.target).collection('products').findOne({});
   if (JSON.stringify(a)!==JSON.stringify(b)) throw new Error('product restore mismatch');
   if (await client.db(p.target).collection('orders').countDocuments()!==1) throw new Error('order missing');
  } else if (p.action === 'clean') {
   await client.db(p.source).dropDatabase();await client.db(p.target).dropDatabase();
  }
 } finally {await client.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
"""
        # mongodb is provided by the project's existing Mongoose dependency.
        driver = ROOT / "api/node_modules/mongodb"
        if not driver.exists():
            driver = ROOT / "api/node_modules/mongoose/node_modules/mongodb"
        def database(action):
            subprocess.run(["node", "-e", js, str(driver)], input=json.dumps({"source": source, "target": target, "action": action}), text=True, check=True, capture_output=True)
        database("seed")
        try:
            self.env.write_text("PRODUCTION_BUILD=true\nDB_USERNAME=backup_fixture\nDB_PASSWORD=fixture-password\nDB_PORT=27017\nDB_NAME="+source+"\nAUTH_SOURCE="+source+"\n")
            self.job.restic("init")
            # Synthetic history proves an age window, including gaps between backup days.
            for days, tag in ((30, backup.TAG), (8, backup.TAG), (2, backup.TAG), (30, "other-backup")):
                timestamp = (dt.datetime.now() - dt.timedelta(days=days)).strftime("%Y-%m-%d %H:%M:%S")
                self.job.restic("backup", "--host", backup.HOST, "--tag", tag, "--time", timestamp, str(self.app))
            self.job.run()
            self.job.retry_retention()
            snapshots = json.loads(self.job.restic("snapshots", "--json"))
            own = [row for row in snapshots if backup.TAG in row.get("tags", [])]
            self.assertEqual(len(own), 2, 'Only recent and fresh recovery points remain; 8/30-day snapshots expire even with missed days')
            self.assertTrue(any("other-backup" in row.get("tags", []) for row in snapshots), 'Other backup sets are preserved')
            self.job.verify()
            status = json.loads((self.job.state / "status.json").read_text())
            self.assertTrue(status["ok"])
            self.assertTrue(status["last_verified_at"])
            restored = self.root / "restore"
            self.job.restic("restore", status["snapshot"], "--target", str(restored))
            app = restored / str(self.app).lstrip("/")
            self.assertEqual((app / "api/.env").read_bytes(), self.env.read_bytes())
            for part in ("images/cover.webp", "files/sample.pdf", "static/admin.html"):
                self.assertEqual((app / "api/upload" / part).read_bytes(), (self.app / "api/upload" / part).read_bytes())
            self.assertFalse((app / "api/node_modules").exists())
            self.assertFalse((app / ".ssh").exists())
            dump = restored / str(self.job.staging).lstrip("/") / "mongodb"
            subprocess.run(["mongorestore", "--host", "127.0.0.1:27017", "--nsInclude", source+".*", "--nsFrom", source+".*", "--nsTo", target+".*", str(dump)], check=True, capture_output=True)
            database("check")
            self.assertFalse(list(self.job.state.glob("mongo-config-*")), "Temporary MongoDB credentials are removed")
            self.job.maintain()
            print("PASS: real encrypted Restic upload/read-back; complete uploads/config restored; actual MongoDB product/order restore; exclusions; retention and integrity checks. Local disposable fixtures only.")
        finally:
            database("clean")


if __name__ == "__main__":
    unittest.main(verbosity=2)
