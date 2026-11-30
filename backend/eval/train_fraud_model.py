"""Train and evaluate the ClaimBeacon fraud-risk classifier.

Usage:
    uv run python -m eval.train_fraud_model --metadata ../dataset/metadata.json

The command writes a joblib model and a JSON metrics artifact. It never hides
small/one-class datasets: ROC-AUC is reported as null when it is undefined.
"""

from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.ml.fraud_model import FEATURE_NAMES, feature_vector, metrics_json


def _label(record: dict[str, Any]) -> int | None:
    if "fraud_label" not in record:
        return None
    return int(bool(record["fraud_label"]))


def train(records: list[dict[str, Any]], random_state: int = 42) -> tuple[Any, dict[str, Any]]:
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import f1_score, precision_score, recall_score, roc_auc_score
    from sklearn.model_selection import train_test_split
    from sklearn.pipeline import Pipeline
    from sklearn.preprocessing import StandardScaler

    labeled = [(feature_vector(record), _label(record)) for record in records]
    labeled = [(features, label) for features, label in labeled if label is not None]
    if len(labeled) < 8:
        raise ValueError("need at least 8 labeled records to train fraud model")
    labels = [label for _, label in labeled]
    if len(set(labels)) < 2:
        raise ValueError("fraud model training requires both positive and negative labels")
    x = [features for features, _ in labeled]
    y = labels
    x_train, x_test, y_train, y_test = train_test_split(
        x, y, test_size=0.25, random_state=random_state, stratify=y
    )
    estimator = Pipeline(
        [
            ("scale", StandardScaler()),
            (
                "classifier",
                LogisticRegression(
                    class_weight="balanced", max_iter=2000, random_state=random_state
                ),
            ),
        ]
    )
    estimator.fit(x_train, y_train)
    probabilities = estimator.predict_proba(x_test)[:, 1]
    predictions = [int(probability >= 0.5) for probability in probabilities]
    metrics: dict[str, Any] = {
        "model_type": "scikit-learn LogisticRegression",
        "model_version": f"fraud-risk-{datetime.now(UTC).strftime('%Y%m%dT%H%M%SZ')}",
        "feature_names": list(FEATURE_NAMES),
        "dataset_size": len(labeled),
        "train_size": len(y_train),
        "test_size": len(y_test),
        "positive_rate": sum(y) / len(y),
        "roc_auc": roc_auc_score(y_test, probabilities) if len(set(y_test)) == 2 else None,
        "f1": f1_score(y_test, predictions, zero_division=0),
        "precision": precision_score(y_test, predictions, zero_division=0),
        "recall": recall_score(y_test, predictions, zero_division=0),
        "threshold": 0.5,
    }
    return estimator, metrics


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Train ClaimBeacon fraud-risk model")
    parser.add_argument(
        "--metadata",
        type=Path,
        default=Path(__file__).resolve().parents[2] / "dataset" / "metadata.json",
    )
    parser.add_argument("--output", type=Path, default=Path("artifacts/fraud_model"))
    args = parser.parse_args(argv)
    records = json.loads(args.metadata.read_text())
    estimator, metrics = train(records)
    args.output.mkdir(parents=True, exist_ok=True)
    import joblib

    model_path = args.output / "fraud_risk.joblib"
    joblib.dump(
        {
            "estimator": estimator,
            "model_version": metrics["model_version"],
            "feature_names": list(FEATURE_NAMES),
        },
        model_path,
    )
    (args.output / "metrics.json").write_text(metrics_json(metrics) + "\n")
    print(metrics_json({**metrics, "model_path": str(model_path)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
