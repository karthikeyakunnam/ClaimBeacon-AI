"""Construct PipelineDeps from infrastructure handles (used by the worker)."""

from __future__ import annotations

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.claims import ClaimsAgent
from app.agents.classifier import ClassifierAgent
from app.agents.fraud import FraudAgent
from app.agents.kyc import KYCAgent
from app.agents.orchestrator import make_decision
from app.agents.policy_rag import PolicyAgent
from app.agents.preprocessor import PreprocessorAgent
from app.agents.state import PipelineDeps
from app.agents.tools import ToolCallingAgent
from app.core.config import settings
from app.ingestion.storage import ObjectStorage
from app.llm.client import LLMClient
from app.ml.fraud_model import load_configured_model
from app.services.fraud_service import FraudService
from app.services.image_forensics import ImageForensics
from app.services.member_service import MemberService
from app.services.rag_service import RagService


def build_deps(
    session: AsyncSession, llm: LLMClient, storage: ObjectStorage, qdrant: Any
) -> PipelineDeps:
    member_service = MemberService(session)
    rag_service = RagService(llm, qdrant)
    return PipelineDeps(
        classifier=ClassifierAgent(llm),
        preprocessor=PreprocessorAgent(llm),
        kyc=KYCAgent(member_service),
        claims=ClaimsAgent(),
        policy=PolicyAgent(rag_service, llm),
        fraud=FraudAgent(FraudService(session), load_configured_model(settings.fraud_model_path)),
        storage=storage,
        forensics=ImageForensics(),
        orchestrator=make_decision,
        tool_agent=ToolCallingAgent.build(member_service, rag_service),
    )
