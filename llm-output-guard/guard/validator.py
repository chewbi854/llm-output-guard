"""Moteur de validation JSON pour réponses structurées générées par un LLM.

Couvre quatre niveaux de contrôle :
1. Parsing JSON strict (rejet des constantes non standard NaN/Infinity et des JSON tronqués).
2. Schéma et types (champs requis, types exacts, exclusion bool/int, champs inconnus).
3. Bornes et formats (intervalles numériques, longueurs de chaîne, expressions régulières, enums).
4. Règles de cohérence métier inter-champs.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import json
import math
import re
from typing import Any, Literal, Mapping, Sequence

Severity = Literal["error", "warning"]
ValidationMode = Literal["baseline", "full"]


@dataclass(frozen=True, slots=True)
class Issue:
    """Anomalie détectée lors de la validation d'une réponse LLM."""

    code: str
    severity: Severity
    field: str
    message: str


@dataclass(frozen=True, slots=True)
class SchemaField:
    """Définition typée d'un champ attendu dans la réponse JSON."""

    name: str
    expected_type: Literal["str", "int", "float", "bool", "list_str"]
    required: bool = True
    nullable: bool = False
    enum: tuple[str, ...] | None = None
    min_value: float | None = None
    max_value: float | None = None
    min_length: int | None = None
    max_length: int | None = None
    pattern: str | None = None


@dataclass(frozen=True, slots=True)
class SampleValidationResult:
    """Résultat complet de validation pour un échantillon donné."""

    sample_id: str
    description: str
    expected_status: str | None
    mode: ValidationMode
    valid: bool
    score: int
    issues: tuple[Issue, ...] = field(default_factory=tuple)

    @property
    def error_count(self) -> int:
        return sum(1 for issue in self.issues if issue.severity == "error")

    @property
    def warning_count(self) -> int:
        return sum(1 for issue in self.issues if issue.severity == "warning")


# Schéma par défaut : qualification structurée d'un ticket de support.
DEFAULT_SCHEMA: tuple[SchemaField, ...] = (
    SchemaField(
        name="ticket_id",
        expected_type="str",
        required=True,
        min_length=8,
        max_length=20,
        pattern=r"^TKT-\d{4,}$",
    ),
    SchemaField(
        name="category",
        expected_type="str",
        required=True,
        enum=("facturation", "technique", "acces", "autre"),
    ),
    SchemaField(
        name="priority",
        expected_type="str",
        required=True,
        enum=("basse", "moyenne", "haute", "critique"),
    ),
    SchemaField(
        name="confidence",
        expected_type="float",
        required=True,
        min_value=0.0,
        max_value=1.0,
    ),
    SchemaField(
        name="estimated_minutes",
        expected_type="int",
        required=True,
        min_value=1,
        max_value=10080,
    ),
    SchemaField(
        name="needs_escalation",
        expected_type="bool",
        required=True,
    ),
    SchemaField(
        name="assigned_team",
        expected_type="str",
        required=False,
        nullable=True,
        enum=("support_l1", "support_l2", "finance", "securite"),
    ),
    SchemaField(
        name="summary",
        expected_type="str",
        required=True,
        min_length=10,
        max_length=280,
    ),
    SchemaField(
        name="sla_breached",
        expected_type="bool",
        required=False,
    ),
    SchemaField(
        name="tags",
        expected_type="list_str",
        required=True,
        min_length=1,
        max_length=8,
    ),
)


def _reject_nonstandard_constant(token: str) -> Any:
    """Interdit NaN, Infinity et -Infinity, invalides en JSON RFC 8259."""
    raise ValueError(f"Constante JSON non standard interdite : {token}")


def _parse_raw_json(raw_output: Any) -> tuple[dict[str, Any] | None, list[Issue]]:
    """Parse une chaîne JSON brute ou valide qu'un objet Python est un dictionnaire."""
    if isinstance(raw_output, str):
        stripped = raw_output.strip()
        if not stripped:
            return None, [
                Issue(
                    code="JSON_EMPTY",
                    severity="error",
                    field="$",
                    message="La réponse brute du LLM est vide.",
                )
            ]
        try:
            parsed = json.loads(
                stripped,
                parse_constant=_reject_nonstandard_constant,
            )
        except (json.JSONDecodeError, ValueError) as exc:
            return None, [
                Issue(
                    code="JSON_PARSE_ERROR",
                    severity="error",
                    field="$",
                    message=f"JSON invalide ou tronqué : {exc}.",
                )
            ]
    else:
        parsed = raw_output

    if not isinstance(parsed, dict):
        return None, [
            Issue(
                code="ROOT_TYPE_ERROR",
                severity="error",
                field="$",
                message=f"L'objet racine doit être un dictionnaire JSON, reçu : {type(parsed).__name__}.",
            )
        ]

    return parsed, []


def _is_valid_int(value: Any) -> bool:
    """Vérifie un entier JSON en excluant explicitement les booléens."""
    return isinstance(value, int) and not isinstance(value, bool)


def _is_valid_float(value: Any) -> bool:
    """Vérifie un nombre fini (int ou float) en excluant les booléens."""
    if isinstance(value, bool):
        return False
    if not isinstance(value, (int, float)):
        return False
    return math.isfinite(float(value))


def _validate_field(spec: SchemaField, value: Any) -> list[Issue]:
    """Valide le type, le format et les bornes d'un champ donné."""
    issues: list[Issue] = []

    if value is None:
        if not spec.nullable:
            issues.append(
                Issue(
                    code="TYPE_NULL",
                    severity="error",
                    field=spec.name,
                    message=f"Le champ '{spec.name}' ne peut pas être null.",
                )
            )
        return issues

    if spec.expected_type == "str":
        if not isinstance(value, str):
            return [
                Issue(
                    code="TYPE_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"Type attendu : str, reçu : {type(value).__name__}.",
                )
            ]
        stripped = value.strip()
        if spec.min_length is not None and len(stripped) < spec.min_length:
            issues.append(
                Issue(
                    code="LENGTH_MIN",
                    severity="error",
                    field=spec.name,
                    message=f"Longueur minimale attendue : {spec.min_length}, reçue : {len(stripped)}.",
                )
            )
        if spec.max_length is not None and len(stripped) > spec.max_length:
            issues.append(
                Issue(
                    code="LENGTH_MAX",
                    severity="error",
                    field=spec.name,
                    message=f"Longueur maximale autorisée : {spec.max_length}, reçue : {len(stripped)}.",
                )
            )
        if spec.pattern is not None and not re.match(spec.pattern, value):
            issues.append(
                Issue(
                    code="PATTERN_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"La valeur '{value}' ne respecte pas le motif '{spec.pattern}'.",
                )
            )
        if spec.enum is not None and value not in spec.enum:
            allowed = ", ".join(spec.enum)
            issues.append(
                Issue(
                    code="ENUM_INVALID",
                    severity="error",
                    field=spec.name,
                    message=f"Valeur '{value}' non autorisée (attendu : {allowed}).",
                )
            )

    elif spec.expected_type == "int":
        if not _is_valid_int(value):
            return [
                Issue(
                    code="TYPE_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"Type attendu : int (hors bool), reçu : {type(value).__name__}.",
                )
            ]
        if spec.min_value is not None and value < spec.min_value:
            issues.append(
                Issue(
                    code="RANGE_MIN",
                    severity="error",
                    field=spec.name,
                    message=f"Valeur {value} inférieure au minimum autorisé ({spec.min_value:g}).",
                )
            )
        if spec.max_value is not None and value > spec.max_value:
            issues.append(
                Issue(
                    code="RANGE_MAX",
                    severity="error",
                    field=spec.name,
                    message=f"Valeur {value} supérieure au maximum autorisé ({spec.max_value:g}).",
                )
            )

    elif spec.expected_type == "float":
        if not _is_valid_float(value):
            return [
                Issue(
                    code="TYPE_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"Type attendu : float/number fini (hors bool), reçu : {type(value).__name__}.",
                )
            ]
        numeric = float(value)
        if spec.min_value is not None and numeric < spec.min_value:
            issues.append(
                Issue(
                    code="RANGE_MIN",
                    severity="error",
                    field=spec.name,
                    message=f"Valeur {numeric:g} inférieure au minimum autorisé ({spec.min_value:g}).",
                )
            )
        if spec.max_value is not None and numeric > spec.max_value:
            issues.append(
                Issue(
                    code="RANGE_MAX",
                    severity="error",
                    field=spec.name,
                    message=f"Valeur {numeric:g} supérieure au maximum autorisé ({spec.max_value:g}).",
                )
            )

    elif spec.expected_type == "bool":
        if not isinstance(value, bool):
            return [
                Issue(
                    code="TYPE_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"Type attendu : bool, reçu : {type(value).__name__}.",
                )
            ]

    elif spec.expected_type == "list_str":
        if not isinstance(value, list):
            return [
                Issue(
                    code="TYPE_MISMATCH",
                    severity="error",
                    field=spec.name,
                    message=f"Type attendu : list[str], reçu : {type(value).__name__}.",
                )
            ]
        if spec.min_length is not None and len(value) < spec.min_length:
            issues.append(
                Issue(
                    code="LIST_MIN",
                    severity="error",
                    field=spec.name,
                    message=f"Nombre minimal d'éléments : {spec.min_length}, reçu : {len(value)}.",
                )
            )
        if spec.max_length is not None and len(value) > spec.max_length:
            issues.append(
                Issue(
                    code="LIST_MAX",
                    severity="error",
                    field=spec.name,
                    message=f"Nombre maximal d'éléments : {spec.max_length}, reçu : {len(value)}.",
                )
            )
        for index, item in enumerate(value):
            if not isinstance(item, str) or not item.strip():
                issues.append(
                    Issue(
                        code="LIST_ITEM_INVALID",
                        severity="error",
                        field=f"{spec.name}[{index}]",
                        message="Chaque tag doit être une chaîne non vide.",
                    )
                )

    return issues


def _validate_business_rules(data: Mapping[str, Any]) -> list[Issue]:
    """Vérifie la cohérence logique et métier entre plusieurs champs."""
    issues: list[Issue] = []

    priority = data.get("priority")
    category = data.get("category")
    needs_escalation = data.get("needs_escalation")
    assigned_team = data.get("assigned_team")
    confidence = data.get("confidence")
    estimated_minutes = data.get("estimated_minutes")
    sla_breached = data.get("sla_breached", False)
    tags = data.get("tags")

    # BR-01 : Un incident critique impose une escalade.
    if priority == "critique" and needs_escalation is False:
        issues.append(
            Issue(
                code="BR01_CRITICAL_NO_ESCALATION",
                severity="error",
                field="needs_escalation",
                message="Un ticket 'critique' doit obligatoirement avoir needs_escalation=true.",
            )
        )

    # BR-02 : Une escalade ne peut pas rester sans équipe ou au support L1.
    if needs_escalation is True and assigned_team in (None, "support_l1"):
        issues.append(
            Issue(
                code="BR02_ESCALATION_TEAM_INVALID",
                severity="error",
                field="assigned_team",
                message="Un ticket escaladé doit être assigné à une équipe supérieure (hors null et support_l1).",
            )
        )

    # BR-03 : Avertissement si un ticket de facturation n'est pas routé vers finance ou L2.
    if category == "facturation" and isinstance(assigned_team, str) and assigned_team not in ("finance", "support_l2"):
        issues.append(
            Issue(
                code="BR03_BILLING_TEAM_MISMATCH",
                severity="warning",
                field="assigned_team",
                message=f"Routage inhabituel : un ticket 'facturation' est assigné à '{assigned_team}'.",
            )
        )

    # BR-04 : Avertissement si la confiance est faible sans escalade humaine.
    if _is_valid_float(confidence) and 0.0 <= float(confidence) < 0.6 and needs_escalation is False:
        issues.append(
            Issue(
                code="BR04_LOW_CONFIDENCE_NO_REVIEW",
                severity="warning",
                field="confidence",
                message=f"Confiance faible ({float(confidence):.2f}) sans escalade : revue humaine recommandée.",
            )
        )

    # BR-05 : Un SLA dépassé est incompatible avec une priorité basse.
    if sla_breached is True and priority == "basse":
        issues.append(
            Issue(
                code="BR05_SLA_LOW_PRIORITY",
                severity="error",
                field="priority",
                message="Contradiction métier : un ticket avec sla_breached=true ne peut pas être de priorité 'basse'.",
            )
        )

    # BR-06 : Un délai supérieur à 4 h sur un ticket critique mérite une alerte.
    if priority == "critique" and _is_valid_int(estimated_minutes) and estimated_minutes > 240:
        issues.append(
            Issue(
                code="BR06_CRITICAL_HIGH_ETA",
                severity="warning",
                field="estimated_minutes",
                message=f"Délai estimé élevé ({estimated_minutes} min) pour un ticket de priorité 'critique'.",
            )
        )

    # BR-07 : Détection des tags dupliqués (insensible à la casse).
    if isinstance(tags, list):
        seen: set[str] = set()
        duplicates: list[str] = []
        for item in tags:
            if isinstance(item, str):
                normalized = item.strip().lower()
                if not normalized:
                    continue
                if normalized in seen and normalized not in duplicates:
                    duplicates.append(normalized)
                seen.add(normalized)
        if duplicates:
            dup_list = ", ".join(duplicates)
            issues.append(
                Issue(
                    code="BR07_DUPLICATE_TAGS",
                    severity="warning",
                    field="tags",
                    message=f"Tags dupliqués détectés : {dup_list}.",
                )
            )

    return issues


def _compute_sample_score(issues: Sequence[Issue]) -> int:
    """Calcule un score de fiabilité sur 100 pour un échantillon unique."""
    penalty = 0
    for issue in issues:
        penalty += 30 if issue.severity == "error" else 10
    return max(0, 100 - penalty)


def validate_payload(
    raw_output: Any,
    *,
    schema: Sequence[SchemaField] = DEFAULT_SCHEMA,
    mode: ValidationMode = "full",
    sample_id: str = "sample",
    description: str = "",
    expected_status: str | None = None,
    allow_extra_fields: bool = False,
) -> SampleValidationResult:
    """Valide une réponse LLM brute ou déjà parsée et retourne un résultat structuré.

    En mode ``baseline``, seul le parsing JSON et la nature objet racine sont vérifiés.
    En mode ``full``, le schéma, les types, les bornes et les règles métier sont appliqués.
    """
    parsed, parse_issues = _parse_raw_json(raw_output)
    if parsed is None:
        issues_tuple = tuple(parse_issues)
        return SampleValidationResult(
            sample_id=sample_id,
            description=description,
            expected_status=expected_status,
            mode=mode,
            valid=False,
            score=0,
            issues=issues_tuple,
        )

    if mode == "baseline":
        return SampleValidationResult(
            sample_id=sample_id,
            description=description,
            expected_status=expected_status,
            mode=mode,
            valid=True,
            score=100,
            issues=(),
        )

    issues: list[Issue] = []
    known_fields = {spec.name for spec in schema}

    for spec in schema:
        if spec.name not in parsed:
            if spec.required:
                issues.append(
                    Issue(
                        code="MISSING_FIELD",
                        severity="error",
                        field=spec.name,
                        message=f"Champ requis manquant : '{spec.name}'.",
                    )
                )
            continue
        issues.extend(_validate_field(spec, parsed[spec.name]))

    if not allow_extra_fields:
        for extra_key in sorted(parsed.keys() - known_fields):
            issues.append(
                Issue(
                    code="UNKNOWN_FIELD",
                    severity="warning",
                    field=extra_key,
                    message=f"Champ inattendu non déclaré dans le schéma : '{extra_key}'.",
                )
            )

    issues.extend(_validate_business_rules(parsed))

    has_errors = any(issue.severity == "error" for issue in issues)
    return SampleValidationResult(
        sample_id=sample_id,
        description=description,
        expected_status=expected_status,
        mode=mode,
        valid=not has_errors,
        score=_compute_sample_score(issues),
        issues=tuple(issues),
    )


def audit_samples(
    samples: Sequence[Mapping[str, Any]],
    *,
    schema: Sequence[SchemaField] = DEFAULT_SCHEMA,
    mode: ValidationMode = "full",
    allow_extra_fields: bool = False,
) -> list[SampleValidationResult]:
    """Audite un lot d'échantillons chargés depuis un fichier JSON de fixtures."""
    results: list[SampleValidationResult] = []
    for index, sample in enumerate(samples, start=1):
        sample_id = str(sample.get("id", f"sample_{index:02d}"))
        description = str(sample.get("description", ""))
        expected_status = (
            str(sample["expected_status"])
            if "expected_status" in sample and sample["expected_status"] is not None
            else None
        )
        raw_output = sample.get("raw_output")
        results.append(
            validate_payload(
                raw_output,
                schema=schema,
                mode=mode,
                sample_id=sample_id,
                description=description,
                expected_status=expected_status,
                allow_extra_fields=allow_extra_fields,
            )
        )
    return results
