"""Typed tool-calling surface for the ClaimBeacon LangGraph agent.

The graph calls four tools per case. Each tool has one narrow responsibility,
returns a small JSON-safe result, and is included in the persisted trace so a
reviewer can see which external evidence lookup informed the decision.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

try:
    from langchain_core.tools import StructuredTool
except ImportError:  # pragma: no cover - only for lightweight local/unit environments
    import inspect

    class StructuredTool:  # type: ignore[no-redef]
        def __init__(self, func: Any, coroutine: Any | None = None) -> None:
            self._func = func
            self._coroutine = coroutine

        @classmethod
        def from_function(cls, func: Any = None, coroutine: Any = None, **_: Any) -> StructuredTool:
            return cls(func, coroutine)

        def invoke(self, payload: dict[str, Any]) -> Any:
            return self._func(**payload)

        async def ainvoke(self, payload: dict[str, Any]) -> Any:
            if self._coroutine is not None:
                return await self._coroutine(**payload)
            result = self._func(**payload)
            return await result if inspect.isawaitable(result) else result

from app.services.fraud_service import date_conflict


class MemberLookup(Protocol):
    async def lookup(
        self,
        member_id: str | None = None,
        policy_number: str | None = None,
        name: str | None = None,
    ) -> Any: ...


class ClauseRetriever(Protocol):
    async def retrieve(self, cpt: list[str], icd: list[str], text: str) -> list[Any]: ...


def normalize_claim_fields(fields: dict[str, Any]) -> dict[str, Any]:
    """Normalize common vision aliases before specialist agents consume them."""
    aliases = {
        "amount": "claim_amount",
        "full_name": "patient_name",
        "icd_code": "icd_codes",
        "cpt_code": "cpt_codes",
        "date": "service_date",
    }
    normalized = dict(fields)
    for source, target in aliases.items():
        if target not in normalized and source in normalized:
            normalized[target] = normalized[source]
    return {
        "fields": normalized,
        "field_count": sum(value not in (None, "", []) for value in normalized.values()),
    }


def calculate_date_consistency(
    service_date: str | None, discharge_date: str | None
) -> dict[str, Any]:
    return {
        "date_conflict": date_conflict(service_date, discharge_date),
        "checked": bool(service_date and discharge_date),
    }


@dataclass
class ToolCallingAgent:
    _tools: dict[str, StructuredTool]

    @classmethod
    def build(cls, members: MemberLookup, rag: ClauseRetriever) -> ToolCallingAgent:
        async def lookup_member(
            member_id: str | None = None,
            policy_number: str | None = None,
            name: str | None = None,
        ) -> dict[str, Any]:
            member = await members.lookup(
                member_id=member_id, policy_number=policy_number, name=name
            )
            return {
                "member_found": member is not None,
                "member_id": getattr(member, "member_id", None),
            }

        async def retrieve_policy_evidence(
            cpt: list[str], icd: list[str], procedure_text: str
        ) -> dict[str, Any]:
            clauses = await rag.retrieve(cpt, icd, procedure_text)
            return {
                "retrieved_count": len(clauses),
                "sections": [str(getattr(clause, "section", "General")) for clause in clauses],
                "has_citation": bool(clauses),
            }

        tools = {
            "normalize_claim_fields": StructuredTool.from_function(
                func=normalize_claim_fields,
                name="normalize_claim_fields",
                description="Normalize extracted claim field aliases without inventing values.",
            ),
            "calculate_date_consistency": StructuredTool.from_function(
                func=calculate_date_consistency,
                name="calculate_date_consistency",
                description="Check whether service and discharge dates conflict.",
            ),
            "lookup_member": StructuredTool.from_function(
                coroutine=lookup_member,
                name="lookup_member",
                description="Look up a member in the authoritative member registry.",
            ),
            "retrieve_policy_evidence": StructuredTool.from_function(
                coroutine=retrieve_policy_evidence,
                name="retrieve_policy_evidence",
                description="Retrieve policy clauses and return only citation metadata.",
            ),
        }
        return cls(tools)

    async def run(
        self,
        identity: dict[str, Any],
        claim_fields: dict[str, Any],
        procedure: dict[str, Any],
        fraud_context: dict[str, Any],
    ) -> list[dict[str, Any]]:
        normalized = self._tools["normalize_claim_fields"].invoke({"fields": claim_fields})
        dates = await self._tools["calculate_date_consistency"].ainvoke(
            {
                "service_date": fraud_context.get("service_date"),
                "discharge_date": fraud_context.get("discharge_date"),
            }
        )
        member = await self._tools["lookup_member"].ainvoke(
            {
                "member_id": identity.get("member_id"),
                "policy_number": identity.get("policy_number"),
                "name": identity.get("name"),
            }
        )
        policy = await self._tools["retrieve_policy_evidence"].ainvoke(
            {
                "cpt": procedure.get("cpt", []),
                "icd": procedure.get("icd", []),
                "procedure_text": procedure.get("text", ""),
            }
        )
        return [
            {"tool": "normalize_claim_fields", "result": normalized},
            {"tool": "calculate_date_consistency", "result": dates},
            {"tool": "lookup_member", "result": member},
            {"tool": "retrieve_policy_evidence", "result": policy},
        ]
