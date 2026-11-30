from __future__ import annotations

import asyncio

from app.agents.tools import ToolCallingAgent
from app.core.pii import redact_text


class _Member:
    member_id = "PT_001"


class _Members:
    async def lookup(self, **_: object):
        return _Member()


class _Clause:
    section = "Section 4.2"


class _Rag:
    async def retrieve(self, *_: object):
        return [_Clause()]


def test_tool_agent_calls_four_tools() -> None:
    agent = ToolCallingAgent.build(_Members(), _Rag())
    trace = asyncio.run(
        agent.run(
            {"member_id": "PT_001", "policy_number": "P-1", "name": "A"},
            {"amount": "100"},
            {"cpt": ["99213"], "icd": ["E11.9"], "text": "office visit"},
            {"service_date": "2026-01-01", "discharge_date": "2026-01-02"},
        )
    )
    assert [item["tool"] for item in trace] == [
        "normalize_claim_fields",
        "calculate_date_consistency",
        "lookup_member",
        "retrieve_policy_evidence",
    ]
    assert trace[2]["result"]["member_found"] is True


def test_pii_redaction_masks_high_confidence_identifiers() -> None:
    redacted = redact_text("Contact rahul@example.com or 555-123-4567. SSN 123-45-6789")
    assert "rahul@example.com" not in redacted
    assert "123-45-6789" not in redacted
