#!/usr/bin/env python3
"""Offline API fixtures plus real encrypted Restic repository preservation checks."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
import urllib.error
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("repair", Path(__file__).with_name("repair-backups.py"))
repair = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair)


class RepairChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "config.json"
        self.config = dict(repository="s3:https://{}/{}/amolbooks".format(repair.backup["ENDPOINT"], repair.backup["BUCKET"]),
                           key_id="master-id", application_key="master-secret", password="preserve-encryption-password",
                           app_dir="/home/amolbooks", state_dir="/var/lib/amolbooks-backup", healthcheck_url="")
        repair.backup["write_json"](self.path, self.config)
        self.auth = dict(accountId="master-id", authorizationToken="private-authorization-token",
                         apiInfo=dict(storageApi=dict(apiUrl="https://api005.backblazeb2.com",
                                                     s3ApiUrl="https://" + repair.backup["ENDPOINT"])))
        self.calls = []

    def api(self, url, authorization, secrets, body=None):
        self.calls.append((url, body))
        if url.endswith("b2_authorize_account"):
            return self.auth
        if url.endswith("b2_list_buckets"):
            return dict(buckets=[dict(bucketName=repair.backup["BUCKET"], bucketId="only-this-bucket")])
        if url.endswith("b2_create_key"):
            self.assertEqual(body["bucketIds"], ["only-this-bucket"])
            self.assertEqual(body["capabilities"], repair.CAPABILITIES)
            self.assertNotIn("writeKeys", body["capabilities"])
            self.assertNotIn("validDurationInSeconds", body)
            return dict(applicationKeyId="standard-id", applicationKey="standard-secret")
        self.assertTrue(url.endswith("b2_delete_key"))
        self.assertEqual(body, dict(applicationKeyId="standard-id"))
        return {}

    def test_master_replaced_only_after_probe_preserving_password_and_settings(self):
        def probe(config, secrets):
            self.assertEqual(json.loads(self.path.read_text()), self.config)
            self.assertEqual(config["key_id"], "standard-id")
            self.assertEqual(config["application_key"], "standard-secret")
        with patch.object(repair, "api", side_effect=self.api), patch.object(repair, "probe_repository", side_effect=probe):
            repair.repair(self.path)
        actual = json.loads(self.path.read_text())
        for key, value in self.config.items():
            if key not in ("key_id", "application_key"):
                self.assertEqual(actual[key], value)
        self.assertEqual(actual["key_id"], "standard-id")
        before = self.path.with_name("config.before-s3-repair.json")
        self.assertEqual(json.loads(before.read_text()), self.config)
        for path in (self.path, before):
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_failed_probe_keeps_config_and_revokes_only_unused_key(self):
        original = self.path.read_bytes()
        with patch.object(repair, "api", side_effect=self.api), patch.object(repair, "probe_repository", side_effect=RuntimeError("wrong password")):
            with self.assertRaisesRegex(RuntimeError, "wrong password"):
                repair.repair(self.path)
        self.assertEqual(self.path.read_bytes(), original)
        self.assertTrue(self.calls[-1][0].endswith("b2_delete_key"))
        self.assertFalse(self.path.with_name("config.before-s3-repair.json").exists())

    def test_standard_key_is_reused_without_creating_or_deleting_keys(self):
        self.auth["accountId"] = "different-account-id"
        original = self.path.read_bytes()
        with patch.object(repair, "api", side_effect=self.api), patch.object(repair, "probe_repository") as probe:
            repair.repair(self.path)
        probe.assert_called_once()
        self.assertEqual(len(self.calls), 1)
        self.assertEqual(self.path.read_bytes(), original)

    def test_provider_and_restic_errors_redact_credentials_and_clear_inherited_env(self):
        secrets = ["private-key", "private-password", "private-token"]
        message = json.dumps(dict(code="unauthorized", message=" ".join(secrets))).encode()
        error = urllib.error.HTTPError("https://api.backblazeb2.com", 401, "Unauthorized", {}, io.BytesIO(message))
        with patch.object(repair.urllib.request, "urlopen", side_effect=error):
            with self.assertRaises(RuntimeError) as raised:
                repair.api("https://api.backblazeb2.com/b2api/v4/b2_authorize_account", "Basic private-token", secrets)
        self.assertTrue(all(s not in str(raised.exception) for s in secrets))
        result = subprocess.CompletedProcess([], 1, "", " ".join(secrets))
        with patch.dict(os.environ, AWS_SESSION_TOKEN="stale-session", RESTIC_PASSWORD_FILE="stale-file"), patch.object(repair.subprocess, "run", return_value=result) as run:
            with self.assertRaises(RuntimeError) as raised:
                repair.probe_repository(self.config, secrets)
        self.assertTrue(all(s not in str(raised.exception) for s in secrets))
        env = run.call_args.kwargs["env"]
        self.assertNotIn("AWS_SESSION_TOKEN", env)
        self.assertNotIn("RESTIC_PASSWORD_FILE", env)
        self.assertEqual(env["AWS_ACCESS_KEY_ID"], self.config["key_id"])

    def test_wrong_region_or_repository_never_changes_config(self):
        self.auth["apiInfo"]["storageApi"]["s3ApiUrl"] = "https://s3.us-west-001.backblazeb2.com"
        original = self.path.read_bytes()
        with patch.object(repair, "api", side_effect=self.api):
            with self.assertRaisesRegex(RuntimeError, "different Backblaze region"):
                repair.repair(self.path)
        self.assertEqual(self.path.read_bytes(), original)
        self.config["repository"] += "-other"
        repair.backup["write_json"](self.path, self.config)
        with patch.object(repair, "api") as api:
            with self.assertRaisesRegex(RuntimeError, "refusing"):
                repair.repair(self.path)
            api.assert_not_called()

    def test_real_restic_init_reuse_and_wrong_password_preserve_repository(self):
        config = dict(self.config, repository=str(Path(self.temp.name) / "repository"))
        repair.probe_repository(config, [config["password"]])
        path = Path(config["repository"]) / "config"
        original = path.read_bytes()
        repair.probe_repository(config, [config["password"]])
        config["password"] = "incorrect-encryption-password"
        with self.assertRaises(RuntimeError):
            repair.probe_repository(config, [config["password"]])
        self.assertEqual(path.read_bytes(), original)

    def test_installer_runs_only_after_successful_repair_and_propagates_failure(self):
        class Job:
            def __init__(self, config):
                pass
            def lock(self):
                return contextlib.nullcontext()
        events = []
        def install(command):
            self.assertEqual(events, ["verified repair"])
            self.assertEqual(command, ["bash", str(repair.ROOT / "install-backups.sh")])
            return subprocess.CompletedProcess(command, 7)
        with patch.dict(repair.backup, CONFIG=self.path, Backup=Job), patch.object(repair.os, "geteuid", return_value=0), patch.object(repair.sys.stdin, "isatty", return_value=True):
            with patch.object(repair, "repair", side_effect=lambda path: events.append("verified repair")), patch.object(repair.subprocess, "run", side_effect=install):
                with self.assertRaises(SystemExit) as raised:
                    repair.main()
                self.assertEqual(raised.exception.code, 7)
            with patch.object(repair, "repair", side_effect=RuntimeError("connection failed")), patch.object(repair.subprocess, "run") as run:
                with self.assertRaisesRegex(RuntimeError, "connection failed"):
                    repair.main()
                run.assert_not_called()


if __name__ == "__main__":
    with contextlib.redirect_stdout(io.StringIO()):
        unittest.main(verbosity=2)
