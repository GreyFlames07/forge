"""Native reports must preserve real failures and stable case identities."""

import json
from pathlib import Path

import pytest

from forge_cli.common import CliError
from forge_cli.reports import normalize


@pytest.mark.parametrize(
    "kind,content,expected",
    [
        (
            "junit",
            '<testsuite><testcase classname="auth" name="valid"/>'
            '<testcase name="bad"><failure/></testcase></testsuite>',
            ["passed", "failed"],
        ),
        (
            "pytest-json",
            json.dumps({"tests": [{"nodeid": "test_auth.py::test_ok", "outcome": "passed"}]}),
            ["passed"],
        ),
        (
            "playwright",
            json.dumps(
                {"suites": [{"specs": [{"id": "auth", "tests": [{"status": "unexpected"}]}]}]}
            ),
            ["failed"],
        ),
        (
            "go-json",
            json.dumps({"Test": "TestAuth", "Package": "auth", "Action": "skip"}),
            ["skipped"],
        ),
    ],
)
def test_native_formats(tmp_path: Path, kind: str, content: str, expected: list[str]) -> None:
    (tmp_path / "report").write_text(content)
    result = normalize(tmp_path, [{"format": kind, "path": "report"}], {})
    assert [test["status"] for test in result] == expected


def test_xml_entity_rejected(tmp_path: Path) -> None:
    (tmp_path / "report").write_text('<!DOCTYPE x [<!ENTITY e "bad">]><testsuite/>')
    with pytest.raises(CliError):
        normalize(tmp_path, [{"format": "junit", "path": "report"}], {})


def test_go_package_failure_is_not_hidden_by_passing_case(tmp_path: Path) -> None:
    events = [
        {"Package": "auth", "Test": "TestValid", "Action": "pass"},
        {"Package": "auth", "Action": "fail"},
    ]
    (tmp_path / "report").write_text("\n".join(json.dumps(event) for event in events))
    tests = normalize(tmp_path, [{"format": "go-json", "path": "report"}], {})
    assert [case["status"] for case in tests] == ["passed", "failed"]


def test_playwright_projects_have_distinct_test_ids(tmp_path: Path) -> None:
    report = {
        "suites": [
            {
                "specs": [
                    {
                        "id": "login",
                        "tests": [
                            {"projectName": "chromium", "status": "expected"},
                            {"projectName": "firefox", "status": "expected"},
                        ],
                    }
                ]
            }
        ]
    }
    (tmp_path / "report").write_text(json.dumps(report))
    tests = normalize(tmp_path, [{"format": "playwright", "path": "report"}], {})
    assert {case["id"] for case in tests} == {"login/chromium", "login/firefox"}


@pytest.mark.parametrize(
    "kind,field", [("pytest-json", "outcome"), ("playwright", "status"), ("go-json", "Action")]
)
@pytest.mark.parametrize("invalid", [None, True, 42, [], {}])
def test_native_status_types_are_rejected(
    tmp_path: Path, kind: str, field: str, invalid: object
) -> None:
    if kind == "pytest-json":
        payload = {"tests": [{"nodeid": "case", field: invalid}]}
    elif kind == "playwright":
        payload = {"suites": [{"specs": [{"id": "case", "tests": [{field: invalid}]}]}]}
    else:
        payload = {"Package": "pkg", "Test": "case", field: invalid}
    (tmp_path / "report").write_text(json.dumps(payload))
    with pytest.raises(CliError):
        normalize(tmp_path, [{"format": kind, "path": "report"}], {})


# @forge:test_case
# id: suite_packages_cli_tests_test_reports_py
# name: test_reports verification
# description: 'Use isolated checkout and service fixtures to exercise CLI boundaries
#   and assert returned identity, state, errors or file effects; provider substitutes
#   do not prove live infrastructure. Authored cases: native formats; xml entity rejected;
#   go package failure is not hidden by passing case; playwright projects have distinct
#   test ids; native status types are rejected.'
# component: component:cli_interface
# verifies: []
# @forge:end


@pytest.mark.parametrize(
    "kind,content",
    [
        (
            "pytest-json",
            json.dumps(
                {"tests": [{"nodeid": "case", "outcome": "passed", "call": {"duration": 0.2}}]}
            ),
        ),
        (
            "playwright",
            json.dumps(
                {
                    "suites": [
                        {
                            "specs": [
                                {
                                    "id": "case",
                                    "tests": [
                                        {"status": "expected", "results": [{"duration": 200}]}
                                    ],
                                }
                            ]
                        }
                    ]
                }
            ),
        ),
        (
            "go-json",
            json.dumps({"Test": "case", "Package": "pkg", "Action": "pass", "Elapsed": 0.2}),
        ),
    ],
)
def test_native_durations_are_preserved(tmp_path: Path, kind: str, content: str) -> None:
    (tmp_path / "report").write_text(content)
    result = normalize(tmp_path, [{"format": kind, "path": "report"}], {})
    assert result[0]["duration_ms"] == 200
