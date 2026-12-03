#!/usr/bin/env python3
"""Repair saved B2 credentials, verify the repository, then finish installation."""
import base64
import json
import os
from pathlib import Path
import runpy
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent
backup = runpy.run_path(str(ROOT / "amolbooks-backup.py"))
CAPABILITIES = ["listAllBucketNames", "listBuckets", "readBuckets", "listFiles",
                "readFiles", "writeFiles", "deleteFiles"]


def redact(value, secrets):
    text = str(value)
    for secret in sorted(filter(None, secrets), key=len, reverse=True):
        text = text.replace(secret, "[REDACTED]")
    return text


def api(url, authorization, secrets, body=None):
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != "https" or not (parsed.hostname or "").endswith(".backblazeb2.com") or parsed.username:
        raise RuntimeError("Refusing an unexpected Backblaze API address")
    request = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                     headers={"Authorization": authorization, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        try:
            detail = json.loads(error.read(16384))
            message = str(detail.get("code", "")) + ": " + str(detail.get("message", ""))
        except (ValueError, UnicodeError):
            message = "HTTP " + str(error.code)
        raise RuntimeError("Backblaze " + redact(message, secrets)) from None
    except (urllib.error.URLError, TimeoutError):
        raise RuntimeError("Backblaze connection failed or timed out; configuration unchanged") from None


def probe_repository(config, secrets):
    env = {k: v for k, v in os.environ.items() if not k.startswith(("AWS_", "RESTIC_"))}
    env.update(RESTIC_REPOSITORY=config["repository"], RESTIC_PASSWORD=config["password"],
               AWS_ACCESS_KEY_ID=config["key_id"], AWS_SECRET_ACCESS_KEY=config["application_key"],
               AWS_DEFAULT_REGION="us-east-005")
    def restic(*arguments):
        try:
            result = subprocess.run(["restic", *arguments], env=env, capture_output=True, text=True, timeout=90)
        except subprocess.TimeoutExpired:
            raise RuntimeError("Restic connection timed out; configuration unchanged") from None
        if result.returncode:
            raise RuntimeError("restic " + " ".join(arguments) + ": " +
                               redact(result.stdout + result.stderr, secrets)[-1800:])
    try:
        restic("cat", "config")
    except RuntimeError:
        # Restic refuses to initialize over an existing repository, including a wrong password.
        restic("init")
        restic("cat", "config")


def repair(path):
    original = backup["read_config"](path)
    expected = "s3:https://{}/{}/amolbooks".format(backup["ENDPOINT"], backup["BUCKET"])
    if original["repository"] != expected:
        raise RuntimeError("Repository differs from the Amolbooks bucket/prefix; refusing to change it")
    secrets = [original.get(k, "") for k in ("password", "key_id", "application_key")]
    token = base64.b64encode((original["key_id"] + ":" + original["application_key"]).encode()).decode()
    secrets.append(token)
    print("1/4 Authenticating saved credentials directly with Backblaze...", flush=True)
    auth = api("https://api.backblazeb2.com/b2api/v4/b2_authorize_account", "Basic " + token, secrets)
    secrets.append(auth["authorizationToken"])
    info = auth["apiInfo"]["storageApi"]
    if info["s3ApiUrl"].rstrip("/") != "https://" + backup["ENDPOINT"]:
        raise RuntimeError("Saved credentials belong to a different Backblaze region; configuration unchanged")
    candidate = dict(original)
    created = None
    base = info["apiUrl"].rstrip("/") + "/b2api/v4/"
    authorization = auth["authorizationToken"]
    if original["key_id"] == auth["accountId"]:
        print("2/4 Master key detected; creating a standard key restricted to the backup bucket...", flush=True)
        buckets = api(base + "b2_list_buckets", authorization, secrets,
                      {"accountId": auth["accountId"], "bucketName": backup["BUCKET"]})["buckets"]
        matching = [b for b in buckets if b["bucketName"] == backup["BUCKET"]]
        if len(matching) != 1:
            raise RuntimeError("Backup bucket not found in this account; configuration unchanged")
        created = api(base + "b2_create_key", authorization, secrets,
                      {"accountId": auth["accountId"], "keyName": "amolbooks-backup-" + str(time.time_ns()),
                       "bucketIds": [matching[0]["bucketId"]], "capabilities": CAPABILITIES})
        candidate.update(key_id=created["applicationKeyId"], application_key=created["applicationKey"])
        secrets.extend([candidate["key_id"], candidate["application_key"]])
    else:
        print("2/4 Standard application key detected; testing it without replacing it...", flush=True)
    print("3/4 Testing encrypted repository access with Restic...", flush=True)
    try:
        for attempt in range(3):
            try:
                probe_repository(candidate, secrets)
                break
            except RuntimeError as error:
                if attempt == 2 or not any(s in str(error).lower() for s in ("access denied", "malformed access key", "invalidaccesskeyid")):
                    raise
                print("Waiting briefly for Backblaze key activation...", flush=True)
                time.sleep(3)
        if candidate != original:
            backup["write_json"](path.with_name("config.before-s3-repair.json"), original)
            backup["write_json"](path, candidate)
    except Exception:
        if created:
            try:
                api(base + "b2_delete_key", authorization, secrets, {"applicationKeyId": created["applicationKeyId"]})
            except Exception:
                print("Warning: an unused application key may remain in Backblaze; configuration was not replaced.", file=sys.stderr)
        raise
    print("4/4 Repository verified. Encryption password retained. Finishing backup installation...", flush=True)


def main():
    os.umask(0o077)
    if os.geteuid() != 0 or not sys.stdin.isatty():
        raise RuntimeError("Run interactively on the VPS: sudo python3 scripts/repair-backups.py")
    path = backup["CONFIG"]
    job = backup["Backup"](backup["read_config"](path))
    with job.lock():
        repair(path)
    # The installer uploads and verifies a backup before enabling the daily timers.
    raise SystemExit(subprocess.run(["bash", str(ROOT / "install-backups.sh")]).returncode)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        detail = str(error) if isinstance(error, RuntimeError) else type(error).__name__
        print("Repair stopped: " + detail + "\nDaily backups are not confirmed active.", file=sys.stderr)
        sys.exit(1)
