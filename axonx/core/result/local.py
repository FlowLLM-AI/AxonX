"""Read immutable result manifests through atomic, per-execution commit records."""

import logging

from finance_mcp.core.files import atomic, checked
from reme_app import FlowError

from ..schema import Manifest
from ..schema.artifacts import checksum, verify_files
from .storage import locate, lock, record, reference, task_dirs


def ordered(items):
    return sorted(items, key=lambda r: (r.get("day", ""), r.get("published_at", "")), reverse=True)


def _read_entry(folder, key, receipt, verify):
    owner = folder
    if "producer" in receipt:
        owner = locate(folder.parents[2], receipt["producer"])
        original = record(owner / "commit.json") or {}
        if original.get(key) != {"checksum": receipt["checksum"]}:
            raise ValueError("Uncommitted producer")
    path = checked(owner / "results", key, "manifest.json")
    if checksum(path) != receipt["checksum"]:
        raise ValueError("Manifest checksum mismatch")
    entry = Manifest.model_validate(record(path)).model_dump(mode="json", exclude_none=True)
    if not reference(owner).items() <= entry.items():
        raise ValueError("Unexpected result owner")
    if verify:
        verify_files(owner, entry["files"])
    return entry


def committed(folder, *, verify=False, only=None):
    return {
        key: _read_entry(folder, key, receipt, verify)
        for key, receipt in (record(folder / "commit.json") or {}).items()
        if only is None or key == only
    }


def published(folder):
    """Skip damaged entries for browsing. Keep producer validation strict for calculations."""
    for key, receipt in (record(folder / "commit.json") or {}).items():
        try:
            entry = _read_entry(folder, key, receipt, False)
        except (FileNotFoundError, KeyError, ValueError) as exc:
            logging.getLogger(__name__).warning("Invalid publication %s/%s: %s", folder, key, exc)
            continue
        yield key, entry


def catalog(workspace, *, day=None):
    rows = {}
    for folder in task_dirs(workspace):
        if not (folder / "run.json").is_file():
            continue
        for key, entry in published(folder):
            if entry.get("view") and (day is None or entry["day"] == str(day)):
                rows[entry["task_name"], entry["task_id"], key] = entry
    return ordered(rows.values())


PUBLIC_COLUMNS = {
    "daily": "trade_date net_value cash count turnover net_return gross_return transaction_cost cash_weight delayed_exits unfilled_entries",
    "positions": "trade_date ts_code shares price value units market_value weight entry_date planned_exit_date exit_delayed",
    "orders": "trade_date ts_code side amount notional fee status reason",
    "trades": "ts_code entry_date exit_date entry_price exit_price principal realized_return fee",
    "rankings": "ts_code rank previous_rank rank_confirmed pred pred_confirmed score score_confirmed signal_price signal_price_confirmed daily_return changes session_amount session_amount_confirmed",
    "rebalance": "ts_code action reason action_confirmed reason_confirmed",
    "summary": "model received previous snapshot replay changed_columns only_live only_confirmed live_snapshot",
}


def project(data, kind):
    return {key: data[key] for key in PUBLIC_COLUMNS[kind].split() if key in data}


class LocalResults:
    def __init__(self, workspace):
        self.workspace = workspace

    def catalog(self):
        fields = {
            "task_name",
            "task_id",
            "day",
            "view",
            "strategy",
            "strategy_label",
            "slot",
            "choices",
            "published_at",
            "filters",
            "model_version",
        }
        return [{k: v for k, v in entry.items() if k in fields} for entry in catalog(self.workspace)]

    def commit(self, result, check):
        folder = result.directory
        entry = result.seal()
        if locate(self.workspace, entry) != folder:
            raise ValueError("Invalid publication directory")
        with lock(self.workspace, "publish", *reference(folder).values()):
            receipts = record(folder / "commit.json") or {}
            if result.key in receipts:
                raise ValueError("Already committed")
            check()
            path = result.path / "manifest.json"
            atomic(path, entry)
            receipts[result.key] = {"checksum": checksum(path)}
            atomic(folder / "commit.json", receipts)
        return entry

    def detail(self, selection):
        from .query import detail

        folder = locate(self.workspace, selection.model_dump())
        if not (folder / "run.json").is_file():
            return None
        for key, entry in published(folder):
            if entry.get("view") != selection.view:
                continue
            for choice in entry["choices"]:
                if choice["choice_id"] == selection.choice_id:
                    return detail(self.workspace, key, entry, choice, selection)
        raise FlowError("not_found")
