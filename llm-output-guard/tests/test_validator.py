"""Tests unitaires couvrant la validation, les cas limites, le rapport et la CLI."""

from __future__ import annotations

import json
from pathlib import Path

from guard.cli import main as cli_main
from guard.report import build_summary, compute_reliability_score, render_markdown_report
from guard.validator import audit_samples, validate_payload

FIXTURES_PATH = Path(__file__).resolve().parent.parent / "fixtures" / "samples.json"


def _make_valid_payload(**overrides: object) -> dict[str, object]:
    """Construit un payload nominal modifiable ponctuellement pour chaque test."""
    base: dict[str, object] = {
        "ticket_id": "TKT-2042",
        "category": "technique",
        "priority": "haute",
        "confidence": 0.88,
        "estimated_minutes": 45,
        "needs_escalation": True,
        "assigned_team": "support_l2",
        "summary": "Erreur 502 intermittente sur la passerelle de paiement régionale.",
        "sla_breached": False,
        "tags": ["paiement", "502"],
    }
    base.update(overrides)
    return base


def test_valid_payload_scores_100() -> None:
    result = validate_payload(json.dumps(_make_valid_payload()), sample_id="ok")
    assert result.valid is True
    assert result.score == 100
    assert result.error_count == 0
    assert result.warning_count == 0


def test_missing_required_fields_are_flagged() -> None:
    payload = _make_valid_payload()
    del payload["summary"]
    del payload["tags"]

    result = validate_payload(payload, sample_id="missing")
    codes = {issue.code for issue in result.issues}

    assert result.valid is False
    assert "MISSING_FIELD" in codes
    assert result.error_count == 2


def test_wrong_types_and_bool_int_trap() -> None:
    payload = _make_valid_payload(
        confidence="0.88",
        estimated_minutes=True,
        needs_escalation="true",
    )
    result = validate_payload(payload, sample_id="types")

    assert result.valid is False
    assert result.error_count == 3
    assert all(issue.code == "TYPE_MISMATCH" for issue in result.issues)


def test_out_of_bounds_values() -> None:
    payload = _make_valid_payload(
        confidence=1.5,
        estimated_minutes=0,
        summary="Court",
    )
    result = validate_payload(payload, sample_id="bounds")
    codes = {issue.code for issue in result.issues}

    assert result.valid is False
    assert {"RANGE_MAX", "RANGE_MIN", "LENGTH_MIN"} <= codes


def test_truncated_and_empty_and_nonstandard_json() -> None:
    truncated = validate_payload('{"ticket_id": "TKT-9000", "prio')
    empty = validate_payload("   ")
    nan_payload = validate_payload(
        json.dumps(_make_valid_payload()).replace("0.88", "NaN")
    )
    array_root = validate_payload('["not", "an", "object"]')

    assert truncated.valid is False
    assert truncated.issues[0].code == "JSON_PARSE_ERROR"
    assert empty.valid is False
    assert empty.issues[0].code == "JSON_EMPTY"
    assert nan_payload.valid is False
    assert nan_payload.issues[0].code == "JSON_PARSE_ERROR"
    assert array_root.valid is False
    assert array_root.issues[0].code == "ROOT_TYPE_ERROR"


def test_business_logic_contradictions() -> None:
    payload = _make_valid_payload(
        category="facturation",
        priority="critique",
        needs_escalation=False,
        assigned_team="securite",
        estimated_minutes=300,
    )
    result = validate_payload(payload, sample_id="contradiction")
    codes = {issue.code for issue in result.issues}

    assert result.valid is False
    assert "BR01_CRITICAL_NO_ESCALATION" in codes
    assert "BR03_BILLING_TEAM_MISMATCH" in codes
    assert "BR06_CRITICAL_HIGH_ETA" in codes


def test_sla_breached_low_priority_and_escalation_l1() -> None:
    payload = _make_valid_payload(
        priority="basse",
        sla_breached=True,
        needs_escalation=True,
        assigned_team="support_l1",
    )
    result = validate_payload(payload, sample_id="sla_l1")
    codes = {issue.code for issue in result.issues}

    assert result.valid is False
    assert "BR02_ESCALATION_TEAM_INVALID" in codes
    assert "BR05_SLA_LOW_PRIORITY" in codes


def test_warnings_do_not_invalidate_payload() -> None:
    payload = _make_valid_payload(
        confidence=0.42,
        needs_escalation=False,
        tags=["API", "api"],
        extra_meta="unexpected",
    )
    result = validate_payload(payload, sample_id="warn")
    codes = {issue.code for issue in result.issues}

    assert result.valid is True
    assert result.error_count == 0
    assert result.warning_count == 3
    assert {
        "BR04_LOW_CONFIDENCE_NO_REVIEW",
        "BR07_DUPLICATE_TAGS",
        "UNKNOWN_FIELD",
    } == codes
    assert result.score == 70


def test_baseline_vs_full_on_fixtures() -> None:
    data = json.loads(FIXTURES_PATH.read_text(encoding="utf-8"))
    samples = data["samples"]

    baseline_results = audit_samples(samples, mode="baseline")
    full_results = audit_samples(samples, mode="full")

    baseline_summary = build_summary(baseline_results, mode="baseline")
    full_summary = build_summary(full_results, mode="full")

    assert baseline_summary.invalid_samples == 1
    assert baseline_summary.false_negatives == 5
    assert full_summary.invalid_samples == 6
    assert full_summary.false_negatives == 0
    assert full_summary.detected_invalid_rate == 100.0


def test_empty_results_report_and_score() -> None:
    assert compute_reliability_score([]) == 0.0
    report = render_markdown_report([], source_path="empty.json")
    assert "0.0 / 100" in report
    assert "Le jeu de données est vide." in report


def test_cli_generates_markdown_and_supports_strict(tmp_path: Path) -> None:
    output_file = tmp_path / "report.md"

    code_default = cli_main(
        ["--input", str(FIXTURES_PATH), "--output", str(output_file)]
    )
    assert code_default == 0
    content = output_file.read_text(encoding="utf-8")
    assert "# Rapport d'audit llm-output-guard" in content
    assert "## Erreurs critiques" in content
    assert "## Avertissements" in content

    code_strict = cli_main(
        ["--input", str(FIXTURES_PATH), "--output", str(output_file), "--strict"]
    )
    assert code_strict == 1

    missing_code = cli_main(
        ["--input", str(tmp_path / "missing.json"), "--output", str(output_file)]
    )
    assert missing_code == 2
