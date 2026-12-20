"""llm-output-guard : validation et audit hors ligne de sorties JSON produites par un LLM."""

from guard.report import build_summary, compute_reliability_score, render_markdown_report
from guard.validator import (
    DEFAULT_SCHEMA,
    Issue,
    SampleValidationResult,
    SchemaField,
    Severity,
    ValidationMode,
    audit_samples,
    validate_payload,
)

__all__ = [
    "DEFAULT_SCHEMA",
    "Issue",
    "SampleValidationResult",
    "SchemaField",
    "Severity",
    "ValidationMode",
    "audit_samples",
    "build_summary",
    "compute_reliability_score",
    "render_markdown_report",
    "validate_payload",
]

__version__ = "0.1.0"
