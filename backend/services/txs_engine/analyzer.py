from __future__ import annotations

import hashlib
import os
from typing import Any, Dict, List, Optional, Tuple

import httpx
from algosdk.encoding import is_valid_address

from .explanation import generate_reasons
from .patterns import check_circular_flow, check_rapid_repeat
from .scoring import calculate_risk_score

# Mock Database / Registry
FLAGGED_WALLETS = [
    "AAAAA_SCAM_WALLET_DO_NOT_SEND",
    "PRTM9YVZW8KLNHQX7GCM2BU6XIE4S3D5ZF1VRYJA",  # High risk sample
]

DEFAULT_INDEXER_URLS = [
    "https://testnet-idx.4160.nodely.dev",
    "https://testnet-idx.algonode.xyz",
    "https://testnet-idx.algonode.cloud",
]


def _indexer_urls() -> List[str]:
    custom = os.getenv("INDEXER_ADDRESS", "").strip().rstrip("/")
    urls = [custom] if custom else []
    for url in DEFAULT_INDEXER_URLS:
        if url not in urls:
            urls.append(url)
    return urls


class TXSEngine:
    def fetch_transactions(self, address: str) -> Tuple[List[Dict[str, Any]], bool, Optional[str]]:
        """
        Fetch up to 100 transactions from Algorand TestNet Indexer endpoints.
        Returns (transactions, is_real_data, error_message).
        """
        if not is_valid_address(address):
            return [], False, "Invalid Algorand address format for Indexer lookup"

        headers = {
            "Accept": "application/json",
            "User-Agent": "BlockSentinel/2.0",
        }
        last_error: Optional[str] = None

        for base_url in _indexer_urls():
            url = f"{base_url}/v2/accounts/{address}/transactions"
            try:
                resp = httpx.get(url, params={"limit": 100}, headers=headers, timeout=10.0)
                resp.raise_for_status()
                payload = resp.json()
                return payload.get("transactions", []), True, None
            except Exception as e:
                last_error = f"{base_url}: {e}"
                print(f"Indexer API Error ({base_url}): {e}")

        # Deterministic fallback when all Indexer endpoints are unreachable
        seed = int(hashlib.sha256(address.encode("utf-8")).hexdigest()[:8], 16)
        count = 5 + (seed % 20)
        return [{"mock": True}] * count, False, last_error

    def parse_wallet_data(self, address: str, transactions: list, is_real_data: bool) -> dict:
        if not is_real_data:
            seed = int(hashlib.sha256(address.encode("utf-8")).hexdigest()[:12], 16)
            return {
                "tx_count": len(transactions),
                "avg_tx_per_day": float(1 + (seed % 15)),
                "wallet_age_days": float(1 + ((seed >> 4) % 90)),
                "unique_addresses": 1 + ((seed >> 8) % 40),
                "max_tx_amount": float(10 + ((seed >> 12) % 2000)),
                "rapid_repeat_tx": check_rapid_repeat(transactions),
                "circular_flow_detected": check_circular_flow(transactions),
                "is_real_data": False,
            }

        if not transactions:
            return {
                "tx_count": 0,
                "avg_tx_per_day": 0.0,
                "wallet_age_days": 0.0,
                "unique_addresses": 0,
                "max_tx_amount": 0.0,
                "rapid_repeat_tx": False,
                "circular_flow_detected": False,
                "is_real_data": True,
            }

        # Parse real data
        tx_count = len(transactions)

        timestamps = [tx.get("round-time") for tx in transactions if tx.get("round-time")]
        if timestamps:
            min_ts = min(timestamps)
            max_ts = max(timestamps)
            wallet_age_seconds = max(max_ts - min_ts, 1)  # Prevent div by zero
            wallet_age_days = float(wallet_age_seconds) / (24 * 3600)
        else:
            wallet_age_days = 0.0

        avg_tx_per_day = tx_count / wallet_age_days if wallet_age_days > 0 else float(tx_count)

        counterparties = set()
        max_amount = 0.0

        for tx in transactions:
            ptx = tx.get("payment-transaction", {})
            if ptx:
                amt = ptx.get("amount", 0) / 1000000.0  # Convert microAlgos to ALGO
                if amt > max_amount:
                    max_amount = amt
                receiver = ptx.get("receiver")
                if receiver and receiver != address:
                    counterparties.add(receiver)
            sender = tx.get("sender")
            if sender and sender != address:
                counterparties.add(sender)

        return {
            "tx_count": tx_count,
            "avg_tx_per_day": avg_tx_per_day,
            "wallet_age_days": wallet_age_days,
            "unique_addresses": len(counterparties),
            "max_tx_amount": max_amount,
            "rapid_repeat_tx": check_rapid_repeat(transactions),
            "circular_flow_detected": check_circular_flow(transactions),
            "is_real_data": True,
        }

    def analyze_wallet(self, address: str) -> Dict[str, Any]:
        # Override for flagged wallets first (avoids invalid Indexer lookup for mock flagged IDs)
        if address in FLAGGED_WALLETS:
            tx_count = 0
            is_real = False
            if is_valid_address(address):
                txs, is_real, _ = self.fetch_transactions(address)
                tx_count = len(txs)
            return {
                "score": 95,
                "risk": "HIGH",
                "reasons": ["DIRECT LINK: Identified as a high-risk or flagged entity"],
                "breakdown": {"activity": 25, "frequency": 25, "recency": 20, "interaction": 0, "large_tx": 0, "pattern": 25},
                "tx_count": tx_count,
                "is_real_data": is_real,
            }

        transactions, is_real_data, indexer_error = self.fetch_transactions(address)
        wallet_data = self.parse_wallet_data(address, transactions, is_real_data)

        # Calculate scores
        result = calculate_risk_score(wallet_data)

        # Generate explanations
        reasons = generate_reasons(wallet_data)

        response: Dict[str, Any] = {
            "score": result["score"],
            "risk": result["risk"],
            "reasons": reasons,
            "breakdown": result["breakdown"],
            "tx_count": wallet_data["tx_count"],
            "is_real_data": wallet_data["is_real_data"],
        }
        if indexer_error:
            response["metadata"] = {"indexer_error": indexer_error}
        return response


engine = TXSEngine()


def analyze_wallet(address: str):
    return engine.analyze_wallet(address)
