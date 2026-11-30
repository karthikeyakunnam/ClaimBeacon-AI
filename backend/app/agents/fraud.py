"""Fraud agent — assembles signals from the case context + history → FraudOutput."""

from __future__ import annotations

from typing import Protocol

from app.db.models import ClaimHistory
from app.ml.fraud_model import FraudRiskModel
from app.schemas.agents import FraudOutput
from app.services.fraud_service import (
    FraudSignals,
    date_conflict,
    proc_diag_mismatch,
    readmission,
    score_case,
    structuring,
)


class SupportsHistory(Protocol):
    async def history(self, member_id: str) -> list[ClaimHistory]: ...


class FraudAgent:
    def __init__(self, service: SupportsHistory, model: FraudRiskModel | None = None) -> None:
        self._service = service
        self._model = model

    async def run(self, ctx: dict, *, case_id: str | None = None) -> FraudOutput:
        """`ctx` carries the aggregated case signals:
        member_id, claim_doc_count, claim_amount, cpt_codes, icd_codes,
        service_date, discharge_date, kyc_flags.
        """
        member_id = ctx.get("member_id")
        history = await self._service.history(member_id) if member_id else []

        sig = FraudSignals(
            duplicate_claim=int(ctx.get("claim_doc_count", 1)) > 1,
            readmission_30d=readmission(ctx.get("service_date"), history),
            date_conflict=date_conflict(ctx.get("service_date"), ctx.get("discharge_date")),
            proc_diag_mismatch=proc_diag_mismatch(
                ctx.get("cpt_codes", []), ctx.get("icd_codes", [])
            ),
            structuring=structuring(ctx.get("claim_amount")),
            name_mismatch="NAME_MISMATCH" in ctx.get("kyc_flags", []),
            history_count=len(history),
        )
        output = score_case(sig)
        if self._model is None:
            return output
        ml_score = self._model.predict_score({**ctx, **vars(sig)})
        # The ML score is a prioritization signal. The deterministic score is
        # retained and the higher score wins, preserving fail-closed behavior.
        score = max(output.fraud_score, ml_score)
        return output.model_copy(
            update={
                "fraud_score": score,
                "risk_level": "HIGH" if score >= 0.6 else "MEDIUM" if score >= 0.3 else "LOW",
                "ml_risk_score": ml_score,
                "model_version": self._model.version,
            }
        )
