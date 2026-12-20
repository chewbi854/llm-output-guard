"""Génération du score de fiabilité global et du rapport Markdown d'audit."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from guard.validator import SampleValidationResult, ValidationMode


@dataclass(frozen=True, slots=True)
class AuditSummary:
    """Agrégats quantitatifs calculés sur un lot de réponses validées."""

    mode: ValidationMode
    total_samples: int
    valid_samples: int
    invalid_samples: int
    warning_samples: int
    critical_errors: int
    warnings: int
    reliability_score: float
    detected_invalid_rate: float | None
    false_negatives: int


def compute_reliability_score(results: Sequence[SampleValidationResult]) -> float:
    """Calcule la moyenne arithmétique des scores sur 100 des échantillons audités."""
    if not results:
        return 0.0
    return round(sum(item.score for item in results) / len(results), 1)


def build_summary(
    results: Sequence[SampleValidationResult],
    *,
    mode: ValidationMode = "full",
) -> AuditSummary:
    """Agrège les indicateurs clés à partir des résultats de validation."""
    total = len(results)
    valid_count = sum(1 for item in results if item.valid)
    invalid_count = total - valid_count
    warning_sample_count = sum(1 for item in results if item.warning_count > 0)
    critical_errors = sum(item.error_count for item in results)
    warnings = sum(item.warning_count for item in results)

    expected_invalid = [item for item in results if item.expected_status == "invalid"]
    false_negatives = sum(1 for item in expected_invalid if item.valid)
    detected_rate: float | None = None
    if expected_invalid:
        detected = len(expected_invalid) - false_negatives
        detected_rate = round((detected / len(expected_invalid)) * 100.0, 1)

    return AuditSummary(
        mode=mode,
        total_samples=total,
        valid_samples=valid_count,
        invalid_samples=invalid_count,
        warning_samples=warning_sample_count,
        critical_errors=critical_errors,
        warnings=warnings,
        reliability_score=compute_reliability_score(results),
        detected_invalid_rate=detected_rate,
        false_negatives=false_negatives,
    )


def _status_label(result: SampleValidationResult) -> str:
    """Retourne un libellé texte lisible sans dépendre uniquement de la couleur."""
    if not result.valid:
        return "Rejeté"
    if result.warning_count > 0:
        return "Valide (avert.)"
    return "Valide"


def _escape_cell(text: str) -> str:
    """Échappe les barres verticales et sauts de ligne pour les tableaux Markdown."""
    return text.replace("|", "\\|").replace("\n", " ")


def render_markdown_report(
    results: Sequence[SampleValidationResult],
    *,
    title: str = "Rapport d'audit llm-output-guard",
    source_path: str | None = None,
    mode: ValidationMode = "full",
) -> str:
    """Produit un rapport Markdown complet prêt à être archivé en CI ou en PR."""
    summary = build_summary(results, mode=mode)
    lines: list[str] = [f"# {title}", ""]

    if source_path:
        lines.append(f"- **Source** : `{source_path}`")
    lines.append(f"- **Mode de validation** : `{summary.mode}`")
    lines.append(f"- **Score de fiabilité global** : **{summary.reliability_score:.1f} / 100**")
    lines.append("")

    lines.extend(
        [
            "## Synthèse",
            "",
            "| Indicateur | Valeur |",
            "| --- | ---: |",
            f"| Échantillons analysés | {summary.total_samples} |",
            f"| Valides | {summary.valid_samples} |",
            f"| Rejetés (erreurs critiques) | {summary.invalid_samples} |",
            f"| Échantillons avec avertissements | {summary.warning_samples} |",
            f"| Total erreurs critiques | {summary.critical_errors} |",
            f"| Total avertissements | {summary.warnings} |",
        ]
    )
    if summary.detected_invalid_rate is not None:
        lines.append(
            f"| Cas invalides détectés (sur attendus) | {summary.detected_invalid_rate:.1f} % |"
        )
        lines.append(f"| Faux négatifs (invalides passés) | {summary.false_negatives} |")

    lines.extend(
        [
            "",
            "## Détail par échantillon",
            "",
            "| ID | Statut | Score | Erreurs | Avert. | Description |",
            "| --- | --- | ---: | ---: | ---: | --- |",
        ]
    )

    if not results:
        lines.append("| — | Aucun échantillon | 0 | 0 | 0 | Le jeu de données est vide. |")
    else:
        for item in results:
            lines.append(
                f"| `{_escape_cell(item.sample_id)}` "
                f"| {_status_label(item)} "
                f"| {item.score}/100 "
                f"| {item.error_count} "
                f"| {item.warning_count} "
                f"| {_escape_cell(item.description)} |"
            )

    critical_entries = [
        (item.sample_id, issue)
        for item in results
        for issue in item.issues
        if issue.severity == "error"
    ]
    warning_entries = [
        (item.sample_id, issue)
        for item in results
        for issue in item.issues
        if issue.severity == "warning"
    ]

    lines.extend(["", "## Erreurs critiques", ""])
    if not critical_entries:
        lines.append("Aucune erreur critique détectée.")
    else:
        for sample_id, issue in critical_entries:
            lines.append(
                f"- **`{sample_id}`** · `{issue.code}` sur `{issue.field}` : {issue.message}"
            )

    lines.extend(["", "## Avertissements", ""])
    if not warning_entries:
        lines.append("Aucun avertissement détecté.")
    else:
        for sample_id, issue in warning_entries:
            lines.append(
                f"- **`{sample_id}`** · `{issue.code}` sur `{issue.field}` : {issue.message}"
            )

    lines.append("")
    return "\n".join(lines)
