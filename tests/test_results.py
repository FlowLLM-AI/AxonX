import pytest
from finance_mcp.utils.files import read

from axonx.results import Publication

DAY = "20240103"
CODE = "600000.SH"


def test_group_publication(tmp_path):
    def publish(day, slot):
        pub = Publication(tmp_path, "example", "backtest", "annual", slot, day)
        return pub.publish(pools=["all"], emas=[40], tops=[5], group=("1445", "1500"))

    index = tmp_path / "published/catalog.json"
    assert publish(DAY, "1445")["pending"] == ["1500"]
    assert not index.exists()
    publish(DAY, "1500")
    assert len(read(index, [])) == 2
    publish("20240102", "1445")
    publish("20240102", "1500")
    assert read(index, [])[0]["day"] == DAY


def test_shared_ledger(tmp_path):
    import polars as pl

    from axonx.trading.simulation import simulate

    days = [DAY, "20240104", "20240105"]
    prices = {
        d: pl.DataFrame(
            {
                "ts_code": [CODE],
                "price": [10.0],
                "adjustment_factor": [1.0],
                "market_status": ["quoted"],
                "can_buy": [True],
                "can_sell": [d != days[1]],
            }
        )
        for d in days
    }
    final = simulate(tmp_path, "1445", prices, {DAY: [{"ts_code": CODE}]}, 1)
    assert final == pytest.approx((1 - 0.0015) / (1 + 0.0005))
    rows = read(tmp_path / "daily.json", [])
    assert [r["count"] for r in rows] == [1, 1, 0]
