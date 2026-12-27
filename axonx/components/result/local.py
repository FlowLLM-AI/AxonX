"""A single commit publishes one result or a complete set of time slots."""

import json

from finance_mcp.utils.files import atomic, checked, read
from reme.app import FlowError

from ...schema.result import Manifest
from .storage import directories, locate, lock, record, reference, task_dirs
from .writer import validate_accounts


def combinations(item):
    return {tuple(sorted((k, v) for k, v in row.items() if k != "id")) for row in item["choices"]}


def identity(item):
    return tuple(item[k] for k in ("strategy", "batch", "slot", "view", "day"))


def ordered(items):
    return sorted(items, key=lambda r: (r.get("day", ""), r.get("published_at", "")), reverse=True)


def batch(item):
    return item["strategy"], item["batch"], item["day"]


def catalog(workspace, *, day=None, signal=None, version=None, studio=False):
    """Only a complete commit makes a task's results visible."""
    items = {}
    for folder in task_dirs(workspace):
        rows = record(folder / "commit.json")
        if rows is None:
            continue
        # Expose only a version marker to Studio. Writers must not replace unknown evidence.
        if studio and any(row["protocol_version"] != 1 for row in rows):
            if version is None:
                for row in rows:
                    protocol = row["protocol_version"]
                    if type(protocol) is int and protocol != 1:
                        items[protocol] = {"protocol_version": protocol}
            continue
        # A bookmarked release stays readable after another backtest of the same day.
        if version is not None and not any(row["version"] == version for row in rows):
            continue
        if rows and day and rows[0]["day"] != day:
            continue
        if rows and signal and (rows[0]["strategy"], rows[0]["batch"]) != signal:
            continue
        group = [Manifest.model_validate(r).model_dump(mode="json", exclude_none=True) for r in rows]
        if not group or not any(reference(folder).items() <= r.items() for r in group):
            raise ValueError("Invalid publication owner")
        first = group[0]
        if first["view"] == "backtest" and first.get("slots"):
            if sorted(r["slot"] for r in group) != first["slots"] or any(
                r["view"] != "backtest"
                or r.get("slots") != first["slots"]
                or batch(r) != batch(first)
                or r["task_name"] != first["task_name"]
                for r in group
            ):
                raise ValueError("Incomplete publication group")
        elif len(group) != 1:
            raise ValueError("Unexpected publication group")
        for entry in group:
            key = identity(entry)
            if key in items and entry["view"] != "backtest":
                raise ValueError("Conflicting published evidence")
            if key not in items or items[key]["published_at"] < entry["published_at"]:
                items[key] = entry
    return ordered(items.values())


def prepared(workspace, task_name, day):
    """Collect private nightly manifests for recovery, never for Studio."""
    entries = {}
    for folder in task_dirs(workspace, task_name):
        for path in directories(checked(folder, "results")):
            row = record(path / "manifest.json")
            if not row or row["day"] != str(day) or row["view"] != "backtest" or not row.get("slots"):
                continue
            entry = Manifest.model_validate(row).model_dump(mode="json", exclude_none=True)
            if not reference(folder).items() <= entry.items() or entry["version"] != path.name:
                raise ValueError("Invalid prepared result")
            key = identity(entry)
            if key in entries:
                raise ValueError("Conflicting prepared results")
            entries[key] = entry
    return entries


PUBLIC_COLUMNS = {
    "daily": "trade_date net_value cash count turnover net_return gross_return transaction_cost cash_weight delayed_exits unfilled_entries",
    "positions": "trade_date ts_code shares price value units market_value weight entry_date planned_exit_date exit_delayed",
    "orders": "trade_date ts_code side amount notional fee status reason",
    "rankings": "ts_code rank previous_rank rank_confirmed pred pred_confirmed score score_confirmed signal_price signal_price_confirmed daily_return changes session_amount session_amount_confirmed",
    "summary": "model received previous snapshot replay changed_cells changed_columns only_live only_confirmed live_snapshot online_version",
}


def project(data, kind):
    return {key: data[key] for key in PUBLIC_COLUMNS[kind].split() if key in data}


def visible_rows(frame, kind):
    columns = [key for key in PUBLIC_COLUMNS[kind].split() if key in frame.columns]
    return json.loads(frame.select(columns).write_json())


class LocalResults:
    def __init__(self, workspace):
        self.workspace = workspace

    def catalog(self):
        return catalog(self.workspace, studio=True)

    def resume(self, task_name, live):
        """Finish an interrupted release without generating a new version."""
        key = (*identity(live)[:3], "backtest", live["day"])
        entry = prepared(self.workspace, task_name, live["day"]).get(key)
        if not entry:
            return None
        if entry["slots"] != live["slots"]:
            raise ValueError("Conflicting publication slots")
        return self.commit(entry)

    def commit(self, entry):
        signal = entry["strategy"], entry["batch"]
        with lock(self.workspace, "publish", *signal):
            items = {identity(r): r for r in catalog(self.workspace, day=entry["day"], signal=signal)}
            key = identity(entry)
            if entry["view"] != "backtest" and key in items:
                saved = items[key]
                if not saved.get("evidence") or saved.get("evidence") != entry.get("evidence"):
                    raise ValueError("Cannot overwrite published evidence")
                return saved
            if entry["view"] == "comparison":
                live = items.get((*key[:3], "online", key[4]))
                if (
                    not live
                    or live["version"] != entry["online_version"]
                    or live["model_version"] != entry["model_version"]
                ):
                    raise ValueError("Unmatched live result")
                if not combinations(entry) <= combinations(live):
                    raise ValueError("Unmatched live choices")
            folder = locate(self.workspace, entry)
            path = checked(folder, "results", entry["version"], "manifest.json")
            if entry["view"] == "backtest" and entry.get("slots"):
                if key in items:
                    if items[key]["version"] != entry["version"]:
                        raise ValueError("Nightly group already published")
                    return items[key]
                group = self._stage_group(entry, path)
                if not group:
                    return entry
            else:
                atomic(path, entry)
                group = [entry]
            atomic(folder / "commit.json", group)
            return entry

    def _stage_group(self, entry, path):
        pending = prepared(self.workspace, entry["task_name"], entry["day"])
        ready = {r["slot"]: r for r in pending.values() if batch(r) == batch(entry)}
        slots = entry["slots"]
        if any(r["slots"] != slots for r in ready.values()):
            raise ValueError("Conflicting publication slots")
        if entry["slot"] in ready:
            if ready[entry["slot"]] != entry:
                raise ValueError("Nightly slot already prepared")
        else:
            atomic(path, entry)
            ready[entry["slot"]] = entry
        if len(ready) != len(slots):
            return []
        group = [ready[s] for s in slots]
        for row in group:
            if identity(row) in pending:
                result = checked(locate(self.workspace, row), "results", row["version"])
                validate_accounts(result, row["day"], row["choices"])
        return group

    def detail(self, selection):
        """Return None when the version belongs to another workspace."""
        import polars as pl

        group = catalog(self.workspace, version=selection.version, studio=True)
        item = next((row for row in group if row["version"] == selection.version), None)
        if item is None:
            return None
        view = selection.view
        if item["protocol_version"] != 1 or item["view"] != view:
            raise FlowError("not_found")
        choice = next((row for row in item["choices"] if row["id"] == selection.choice_id), None)
        if not choice:
            raise FlowError("not_found")
        root = checked(locate(self.workspace, item), "results", selection.version)
        if view == "backtest":
            folder = checked(root, selection.choice_id)
            daily = read(checked(folder, "daily.json"))
            day = selection.day or daily[-1]["trade_date"]
            if day not in {r["trade_date"] for r in daily}:
                raise FlowError("not_found")
            result = {"day": day, "daily": [project(row, "daily") for row in daily]}
            for key in ("positions", "orders"):
                frame = (
                    pl.scan_parquet(checked(folder, f"{key}.parquet"))
                    .filter(pl.col("trade_date") == day)
                    .collect()
                )
                result[key] = visible_rows(frame, key)
            return result
        if selection.day and item["day"] != selection.day:
            raise FlowError("not_found")
        top = pl.col("rank") <= choice["top"]
        if view == "comparison":
            top |= pl.col("rank_confirmed") <= choice["top"]
        for f in item["filters"]:
            key = f["key"]
            if key != "top":
                top &= pl.col(key) == choice[key]
        rows = pl.scan_parquet(checked(root, "rankings.parquet")).filter(top).collect()
        return {
            "rows": visible_rows(rows, "rankings"),
            "summary": project(read(checked(root, "summary.json")), "summary"),
        }
