"""A small, auditable scikit-learn claim-risk model.

The runtime rule engine remains fail-closed and explainable. When a trained
artifact is configured, this model adds an ML risk score as a second signal;
it never replaces the rule-level evidence or makes a definitive fraud finding.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

FEATURE_NAMES: tuple[str, ...] = (
    "claim_amount_scaled",
    "document_count",
    "duplicate_claim",
    "readmission_30d",
    "date_conflict",
    "proc_diag_mismatch",
    "structuring",
    "name_mismatch",
    "missing_fields",
    "uncovered_procedure",
    "expired_id",
    "tampered_id",
    "blur_simulated",
)


def _number(value: Any, default: float = 0.0) -> float:
    try:
        return float(str(value).replace("₹", "").replace(",", "").strip())
    except (TypeError, ValueError):
        return default


def _flag(record: dict[str, Any], name: str) -> float:
    flags = set(record.get("edge_flags") or [])
    return float(bool(record.get(name) or name in flags))


def feature_vector(record: dict[str, Any]) -> list[float]:
    """Build leakage-aware numeric features from observable claim evidence."""
    amount = _number(
        record.get("claim_amount")
        or (record.get("claim") or {}).get("claim_amount")
        or (record.get("fields") or {}).get("claim_amount")
    )
    features = {
        "claim_amount_scaled": min(max(amount, 0.0) / 10000.0, 10.0),
        "document_count": _number(
            record.get("document_count") or record.get("claim_doc_count"), 1.0
        ),
        "duplicate_claim": _flag(record, "duplicate_claim"),
        "readmission_30d": _flag(record, "readmission_30d"),
        "date_conflict": _flag(record, "date_conflict"),
        "proc_diag_mismatch": _flag(record, "proc_diag_mismatch"),
        "structuring": _flag(record, "structuring"),
        "name_mismatch": float(
            bool(record.get("name_mismatch") or "NAME_MISMATCH" in (record.get("kyc_flags") or []))
        ),
        "missing_fields": _flag(record, "missing_fields"),
        "uncovered_procedure": _flag(record, "uncovered_procedure"),
        "expired_id": _flag(record, "expired_id"),
        "tampered_id": _flag(record, "tampered_id"),
        "blur_simulated": _flag(record, "blur_simulated"),
    }
    return [features[name] for name in FEATURE_NAMES]


class FraudRiskModel:
    """Thin runtime wrapper around a persisted sklearn pipeline."""

    def __init__(
        self,
        estimator: Any,
        version: str,
        feature_names: tuple[str, ...] = FEATURE_NAMES,
    ):
        self.estimator = estimator
        self.version = version
        self.feature_names = feature_names

    def predict_score(self, record: dict[str, Any]) -> float:
        probability = self.estimator.predict_proba([feature_vector(record)])[0][1]
        return round(float(probability), 4)

    @classmethod
    def load(cls, path: str | Path) -> FraudRiskModel:
        import joblib

        payload = joblib.load(path)
        estimator = payload["estimator"] if isinstance(payload, dict) else payload
        version = (
            payload.get("model_version", "unknown") if isinstance(payload, dict) else "unknown"
        )
        names = (
            tuple(payload.get("feature_names", FEATURE_NAMES))
            if isinstance(payload, dict)
            else FEATURE_NAMES
        )
        return cls(estimator, version, names)


def load_configured_model(path: str) -> FraudRiskModel | None:
    if not path:
        return None
    model_path = Path(path)
    if not model_path.exists():
        raise FileNotFoundError(f"configured fraud model does not exist: {model_path}")
    return FraudRiskModel.load(model_path)


def metrics_json(metrics: dict[str, Any]) -> str:
    """Stable JSON rendering for CI artifacts and the evaluation dashboard."""
    return json.dumps(metrics, indent=2, sort_keys=True)
