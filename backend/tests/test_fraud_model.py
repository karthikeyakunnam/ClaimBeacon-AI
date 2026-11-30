from __future__ import annotations

import pytest

sklearn = pytest.importorskip("sklearn")

from app.ml.fraud_model import feature_vector  # noqa: E402
from eval.train_fraud_model import train  # noqa: E402


def _record(i: int) -> dict:
    return {
        "fraud_label": i % 2 == 0,
        "claim_amount": 9500 if i % 2 == 0 else 1200,
        "document_count": 2 if i % 2 == 0 else 1,
        "edge_flags": ["structuring"] if i % 2 == 0 else [],
    }


def test_feature_vector_is_numeric_and_stable() -> None:
    assert len(feature_vector(_record(0))) == 13
    assert feature_vector(_record(0))[0] > feature_vector(_record(1))[0]


def test_training_reports_required_metrics() -> None:
    estimator, metrics = train([_record(i) for i in range(20)])
    assert estimator is not None
    assert set(("roc_auc", "f1", "precision", "recall")) <= metrics.keys()
