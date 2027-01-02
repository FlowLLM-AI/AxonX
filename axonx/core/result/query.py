"""Public projections only. File paths and private inputs never come from the client."""

from finance_mcp.core.files import checked
from reme_app import FlowError

from ..schema.artifacts import checksum
from .local import committed, project, published
from .metrics import metrics
from .storage import locate, record, task_dirs


def table(root, entry, kind, choice=None, day=None):
    import polars as pl

    path = checked(root, kind + ".parquet")
    name = next((k for k in entry["files"] if k.startswith("results/") and k.endswith("/" + path.name)), None)
    if name is None or checksum(path) != entry["files"][name]:
        raise ValueError("Changed public data")
    lf = pl.scan_parquet(path)
    if choice:
        lf = lf.filter(pl.col("choice_id") == choice)
    if day:
        lf = lf.filter(pl.col("exit_date" if kind == "trades" else "trade_date") == day)
    return lf.collect()


def chain(workspace, key, entry, choice):
    seen = set()
    while True:
        token = choice["choice_id"]
        owner = locate(workspace, entry)
        if (owner, key) in seen:
            raise ValueError("Cyclic account history")
        seen.add((owner, key))
        yield checked(owner, "results", key), entry, token
        ref = entry.get("previous", {}).get(token)
        if ref is None:
            return
        folder = locate(workspace, ref)
        key = ref["key"]
        commit = record(folder / "commit.json") or {}
        if commit.get(key, {}).get("checksum") != ref["checksum"]:
            raise ValueError("Unconfirmed predecessor")
        previous = committed(folder, only=key)[key]
        if entry["inputs"].get("previous") != int(previous["day"]):
            raise ValueError("Missing predecessor session")
        if (
            previous["day"] >= entry["day"]
            or previous["slot"] != entry["slot"]
            or previous.get("view") != "backtest"
        ):
            raise ValueError("Invalid predecessor")
        match = [r for r in previous["choices"] if {**r, "choice_id": token} == choice]
        if len(match) != 1:
            raise ValueError("Different account settings")
        choice = match[0]
        entry = previous


def interval(rows, start=None, end=None, period=None):
    part = [
        r for r in rows if (not start or r["trade_date"] >= start) and (not end or r["trade_date"] <= end)
    ]
    if period:
        part = part[-period:]
    if not part:
        raise FlowError("not_found")
    first = part[0]
    index = rows.index(first)
    base = (
        rows[index - 1]["net_value"]
        if index
        else first["net_value"] / (1 + first["net_return"])
        if "net_return" in first
        else 1.0
    )
    return part, base


def detail(workspace, key, entry, choice, selection):
    import polars as pl

    root = checked(locate(workspace, entry), "results", key)
    if selection.view == "backtest":
        history = list(chain(workspace, key, entry, choice))
        data = []
        by_day = {}
        trades = []
        benchmarks = {}
        for folder, item, token in reversed(history):
            rows = table(folder, item, "daily", token).to_dicts()
            for row in rows:
                by_day[row["trade_date"]] = (folder, item, token)
            data.extend(rows)
            if selection.section == "detail" and (folder / "trades.parquet").exists():
                trades.extend(table(folder, item, "trades", token).to_dicts())
            if (folder / "benchmarks.parquet").exists():
                ref = table(folder, item, "benchmarks")
                if "pool" in ref:
                    ref = ref.filter(pl.col("pool") == choice["pool"])
                for r in ref.to_dicts():
                    for column in ("mean", "median", "index"):
                        if column in r:
                            benchmarks.setdefault(column, {})[r["trade_date"]] = r[column]
        rows, base = interval(data, selection.start, selection.end, selection.period)
        days = [r["trade_date"] for r in rows]
        day = selection.day or days[-1]
        if day not in days:
            raise FlowError("not_found")
        window = [r for r in trades if days[0] <= r["exit_date"] <= days[-1]]
        output = {
            "day": day,
            "benchmarks": {name: [values.get(d) for d in days] for name, values in benchmarks.items()},
            "daily": [project(r, "daily") for r in rows],
            "base": base,
            "metrics": metrics(rows, base, benchmarks, window, list(by_day)),
        }
        if selection.section == "detail":
            folder, item, token = by_day[day]
            for kind in ("positions", "orders", "trades"):
                if kind == "trades" and not (folder / "trades.parquet").exists():
                    continue
                output[kind] = [project(r, kind) for r in table(folder, item, kind, token, day).to_dicts()]
        return output
    if selection.day and entry["day"] != selection.day:
        raise FlowError("not_found")
    rows = table(root, entry, "rankings")
    for column in set(rows.columns) & set(choice) - {"choice_id"}:
        rows = rows.filter(pl.col(column) == choice[column])
    mask = pl.col("rank") <= choice["top"]
    if entry["view"] == "comparison":
        mask |= pl.col("rank_confirmed") <= choice["top"]
    summary = project(entry.get("summary", {}), "summary")
    if "changed_columns" in summary:
        summary["changed_cells"] = sum(summary["changed_columns"].values())
    token = choice["choice_id"]
    actions = table(root, entry, "rebalance", token)
    return {
        "rows": [project(r, "rankings") for r in rows.filter(mask).to_dicts()],
        "summary": summary,
        "rebalance": [project(r, "rebalance") for r in actions.to_dicts()],
        "unavailable": entry.get("unavailable", {}).get(token),
    }


def accounts(workspace, query):
    """Read each daily table once. Follow verified links to omit superseded account days."""
    from .storage import reference

    groups = []
    superseded = set()
    for folder in task_dirs(workspace):
        if not (folder / "run.json").exists():
            continue
        for key, item in published(folder):
            if item.get("view") != "backtest" or not reference(folder).items() <= item.items():
                continue
            groups.append((folder, key, item))
            for ref in item["previous"].values():
                superseded.add((ref["task_name"], ref["task_id"], ref["key"]))
    result = []
    for folder, key, item in groups:
        if (item["task_name"], item["task_id"], key) in superseded:
            continue
        if query.strategy and item["strategy"] != query.strategy or query.slot and item["slot"] != query.slot:
            continue
        choices = [c for c in item["choices"] if query.filters.items() <= c.items()]
        if not choices:
            continue
        root = checked(folder, "results", key)
        by_id = table(root, item, "daily").partition_by("choice_id", as_dict=True)
        references = {}
        if (root / "benchmarks.parquet").is_file():
            for r in table(root, item, "benchmarks").to_dicts():
                scores = references.setdefault(r.get("pool"), {})
                for k in ("mean", "median", "index"):
                    if k in r:
                        scores.setdefault(k, {})[r["trade_date"]] = r[k]
        for choice in choices:
            token = choice["choice_id"]
            rows = by_id[token,].to_dicts()
            if token in item["previous"]:
                for prior, source, old in list(chain(workspace, key, item, choice))[1:]:
                    rows = table(prior, source, "daily", old).to_dicts() + rows
            try:
                part, base = interval(rows, query.start, query.end, query.period)
            except FlowError:
                continue
            result.append(
                {
                    **reference(folder),
                    "strategy": item["strategy"],
                    "slot": item["slot"],
                    "choice": choice,
                    "start": part[0]["trade_date"],
                    "end": part[-1]["trade_date"],
                    "metrics": metrics(part, base, references.get(choice.get("pool"), references.get(None))),
                }
            )
    return result
