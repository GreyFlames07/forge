"""Native project operations; no application or database substitutes."""

import importlib.util
import io
import json
import os
import signal
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

request = json.loads(Path(os.environ["FORGE_INPUT"]).read_text())
identity = request["maintenance"]
stage = identity["stage"]
directory = Path(os.environ["FORGE_OUTPUT_DIR"])
runtime = Path(".forge/local/service.json")
runtime.parent.mkdir(parents=True, exist_ok=True)
result = {
    "schema_version": "1.0.0",
    "run_id": request["id"],
    "repository_id": request["repository_id"],
    "environment": request["environment"],
    "actual_sha": request["source"]["actual_sha"],
    "working_tree_digest": request["source"]["working_tree_digest"],
    "state": "succeeded",
}

if stage.endswith("deploy"):
    runtime.unlink(missing_ok=True)
    with (runtime.parent / "service.log").open("wb") as log:
        child = subprocess.Popen(
            [sys.executable, "app/service.py", str(runtime)],
            stdout=log,
            stderr=log,
            start_new_session=True,
        )
    # Cold hosted runners must initialize the real CLI before publishing readiness.
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if runtime.exists():
            break
        if child.poll() is not None:
            raise RuntimeError("Real application failed to start")
        time.sleep(0.05)
    else:
        os.killpg(child.pid, signal.SIGTERM)
        child.wait(timeout=5)
        raise RuntimeError(
            "Real Forge verification host did not become ready; inspect "
            + str(runtime.with_suffix(".log"))
        )
    value = json.loads(runtime.read_text())
    value["pid"] = child.pid
    runtime.write_text(json.dumps(value))
    result["deployment"] = {
        "id": str(runtime.resolve()),
        "observed_revision": value["revision"],
        "mode": identity["mode"],
        "health": "healthy",
    }
elif stage.endswith("cleanup"):
    value = json.loads(runtime.read_text())
    if str(runtime.resolve()) != identity["deployment"]:
        raise RuntimeError("Refusing cleanup of a different deployment")
    os.kill(value["pid"], signal.SIGTERM)
else:
    value = json.loads(Path(identity["deployment"]).read_text())
    origin = "http://127.0.0.1:" + str(value["port"])
    transcript = []

    def call(path, payload=None):
        req = urllib.request.Request(
            origin + path,
            data=json.dumps(payload).encode() if payload is not None else None,
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=5) as response:
            body = json.load(response)
        transcript.append({"path": path, "response": body})
        return body

    class Journey(unittest.TestCase):
        def test_connected_flow(self):
            if "--authored-journey" in sys.argv:
                path = Path("tests/incident_test.py")
                spec = importlib.util.spec_from_file_location("incident_test", path)
                module = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(module)
                module.verify(call, identity)
                return
            self.assertEqual(call("/revision")["revision"], identity["deployed_revision"])
            call("/tickets", {"request": identity["incident"]})
            saved = call("/tickets")["tickets"]
            self.assertEqual(
                saved, sorted([["FORGE-HEALTH", "ready"], [identity["incident"], "ready"]])
            )
            call("/tickets", {"request": identity["incident"]})
            self.assertEqual(call("/tickets")["tickets"], saved)
            storage = call("/storage")
            self.assertEqual(storage["backend"], "forge-json")
            self.assertEqual(storage["sqlite_files"], 0)
            self.assertTrue(storage["private"])
            self.assertGreaterEqual(storage["files"], 3)
            self.assertEqual(
                len([r for r in call("/tickets")["launches"] if r["id"] == identity["incident"]]), 1
            )
            with self.assertRaises(urllib.error.HTTPError) as denied:
                call("/admin")
            self.assertEqual(denied.exception.code, 403)
            if stage == "recovery":
                call("/backup", {})
                call("/tickets", {"request": "FORGE-AFTER-BACKUP"})
                call("/restore", {})
                call("/interrupt", {})
                self.assertEqual(call("/tickets")["tickets"], saved)
                call("/tickets", {"request": identity["incident"]})
                self.assertEqual(call("/tickets")["tickets"], saved)

    outcome = unittest.TextTestRunner(stream=io.StringIO()).run(
        unittest.defaultTestLoader.loadTestsFromTestCase(Journey)
    )
    suite = ET.Element("testsuite")
    case = ET.SubElement(suite, "testcase", classname="Journey", name="test_connected_flow")
    if outcome.errors:
        ET.SubElement(case, "error").text = outcome.errors[0][1]
    if outcome.failures:
        ET.SubElement(case, "failure").text = outcome.failures[0][1]
    ET.ElementTree(suite).write(directory / "junit.xml")
    (directory / "journey.json").write_text(json.dumps(transcript))
    result.update(
        state="succeeded" if outcome.wasSuccessful() else "failed",
        reports=[{"format": "junit", "path": "junit.xml"}],
        artifacts=["journey.json"],
    )
    result["verification"] = {
        **identity,
        "revision": value["revision"],
        "dependencies_real": True,
        "material_differences": False,
        "differences": [],
        "services": {"app": {"mode": "real", "target": origin, "revision": value["revision"]}},
        "journeys": [
            {
                "id": "save",
                "flow": "flow:create_forge_ticket",
                "test_ids": ["Journey::test_connected_flow"],
                "steps": ["request", "persist"],
                "readbacks": ["saved_forge_ticket"],
                "artifacts": ["journey.json"],
            }
        ],
    }

Path(os.environ["FORGE_RESULT"]).write_text(json.dumps(result))
raise SystemExit(0 if result["state"] == "succeeded" else 1)
