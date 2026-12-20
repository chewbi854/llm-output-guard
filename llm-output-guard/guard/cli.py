"""Interface en ligne de commande pour llm-output-guard.

Exemple :
    python -m guard.cli --input fixtures/samples.json --output report.md
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any, Sequence

from guard.report import build_summary, render_markdown_report
from guard.validator import ValidationMode, audit_samples


def _load_samples(input_path: Path) -> list[dict[str, Any]]:
    """Charge la liste d'échantillons depuis un fichier JSON."""
    if not input_path.is_file():
        raise FileNotFoundError(f"Fichier d'entrée introuvable : {input_path}")

    raw_text = input_path.read_text(encoding="utf-8")
    payload = json.loads(raw_text)

    if isinstance(payload, dict) and isinstance(payload.get("samples"), list):
        items = payload["samples"]
    elif isinstance(payload, list):
        items = payload
    else:
        raise ValueError(
            "Format d'entrée invalide : une liste JSON ou un objet contenant la clé 'samples' est attendu."
        )

    if not all(isinstance(entry, dict) for entry in items):
        raise ValueError("Chaque échantillon du fichier d'entrée doit être un objet JSON.")

    return items


def build_parser() -> argparse.ArgumentParser:
    """Construit le parseur d'arguments CLI."""
    parser = argparse.ArgumentParser(
        prog="llm-output-guard",
        description="Valide et audite des réponses JSON produites par un LLM puis génère un rapport Markdown.",
    )
    parser.add_argument(
        "--input",
        required=True,
        type=Path,
        help="Chemin vers le fichier JSON d'échantillons (ex. fixtures/samples.json).",
    )
    parser.add_argument(
        "--output",
        required=True,
        type=Path,
        help="Chemin de sortie du rapport Markdown (ex. report.md).",
    )
    parser.add_argument(
        "--mode",
        choices=("baseline", "full"),
        default="full",
        help="baseline : syntaxe JSON seule ; full : schéma, types, bornes et règles métier.",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Retourne le code de sortie 1 si au moins une erreur critique est détectée.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    """Point d'entrée principal de la CLI."""
    parser = build_parser()
    args = parser.parse_args(argv)
    mode: ValidationMode = args.mode

    try:
        samples = _load_samples(args.input)
    except (FileNotFoundError, OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"Erreur de chargement : {exc}", file=sys.stderr)
        return 2

    results = audit_samples(samples, mode=mode)
    report = render_markdown_report(
        results,
        source_path=str(args.input),
        mode=mode,
    )

    try:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report, encoding="utf-8")
    except OSError as exc:
        print(f"Erreur d'écriture du rapport : {exc}", file=sys.stderr)
        return 2

    summary = build_summary(results, mode=mode)
    print(
        f"Rapport généré : {args.output} | "
        f"mode={summary.mode} | "
        f"score={summary.reliability_score:.1f}/100 | "
        f"valides={summary.valid_samples}/{summary.total_samples} | "
        f"erreurs={summary.critical_errors} | "
        f"avertissements={summary.warnings}"
    )

    if args.strict and summary.critical_errors > 0:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
