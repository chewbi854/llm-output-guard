# Benchmark avant / après règles (`fixtures/samples.json`)

Mesures reproductibles obtenues hors ligne sur les 8 échantillons de `fixtures/samples.json` (2 cas valides attendus, 6 cas invalides attendus) avec Python 3.11+.

Commandes de reproduction :

```bash
python -m guard.cli --input fixtures/samples.json --output report-baseline.md --mode baseline
python -m guard.cli --input fixtures/samples.json --output report.md --mode full
```

## Comparaison globale

| Indicateur | Avant règles (`baseline` : JSON seul) | Après règles (`full` : schéma + bornes + métier) | Écart |
| --- | ---: | ---: | ---: |
| Échantillons analysés | 8 | 8 | 0 |
| Échantillons acceptés | 7 | 2 | -5 |
| Échantillons rejetés | 1 | 6 | +5 |
| Cas invalides détectés (sur 6 attendus) | 1 / 6 (16,7 %) | 6 / 6 (100,0 %) | +83,3 pts |
| Faux négatifs (invalides laissés passer) | 5 | 0 | -5 |
| Erreurs critiques signalées | 1 | 12 | +11 |
| Avertissements signalés | 0 | 4 | +4 |
| Score de fiabilité affiché | 87,5 / 100 | 41,2 / 100 | -46,3 pts |

> **Lecture du score** : la baisse du score de `87,5` à `41,2` traduit l'élimination des faux négatifs. En mode `baseline`, un simple `json.loads` laisse passer 5 réponses invalides sur 6, donnant une illusion de fiabilité élevée.

## Résultat détaillé par fixture

| ID | Attendu | Avant (`baseline`) | Après (`full`) | Codes détectés en mode `full` |
| --- | --- | --- | --- | --- |
| `valid_standard` | valide | Valide (100) | Valide (100) | — |
| `valid_with_warnings` | valide | Valide (100) | Valide (avert., 80) | `BR04_LOW_CONFIDENCE_NO_REVIEW`, `BR07_DUPLICATE_TAGS` |
| `missing_required_field` | invalide | Valide (100) — *manqué* | Rejeté (40) | `MISSING_FIELD` (x2) |
| `wrong_type` | invalide | Valide (100) — *manqué* | Rejeté (10) | `TYPE_MISMATCH` (x3) |
| `out_of_bounds` | invalide | Valide (100) — *manqué* | Rejeté (10) | `RANGE_MAX`, `RANGE_MIN`, `LENGTH_MIN` |
| `truncated_json` | invalide | Rejeté (0) | Rejeté (0) | `JSON_PARSE_ERROR` |
| `logic_contradiction` | invalide | Valide (100) — *manqué* | Rejeté (60) | `BR01_CRITICAL_NO_ESCALATION`, `BR06_CRITICAL_HIGH_ETA` |
| `logic_contradiction_sla_routing` | invalide | Valide (100) — *manqué* | Rejeté (30) | `BR02_ESCALATION_TEAM_INVALID`, `BR03_BILLING_TEAM_MISMATCH`, `BR05_SLA_LOW_PRIORITY` |

## Limites de ce benchmark

- Le jeu d'essai comprend 8 cas synthétiques ciblés pour illustrer chaque catégorie de défaut ; il ne remplace pas un jeu d'évaluation représentatif de vos prompts de production.
- Les taux de détection ne mesurent pas encore les faux positifs sur des formulations métier ambiguës ni les latences sur des lots volumineux.
