from reme_app import register

from axonx.core.result import Publication
from axonx.core.tasks import BACKTEST, OfflineTask

from ..schema import BacktestRequest


@register("a158_backtest")
class A158BacktestTask(OfflineTask):
    contract = BACKTEST
    input_model = BacktestRequest

    def execute_stage(self, ctx, args, run, *, selection, dataset):
        import polars as pl

        from ..strategy.simulation import simulate

        rows = pl.read_parquet(selection / "data/ranks.parquet")
        start = pl.read_parquet(selection / "data/sessions.parquet")["trade_date"].min()
        quotes = pl.read_parquet(dataset / "data/quotes.parquet")
        prices = {
            d: p
            for (d,), p in quotes.filter(pl.col("trade_date") >= start)
            .partition_by("trade_date", as_dict=True)
            .items()
        }
        pub = Publication(run.directory, "a158", "backtest", "1500", max(prices), strategy_label="A158")
        for pool in ("all", "hs300"):
            ranks = rows.filter(pl.col("pool") == pool)
            signals = {
                d: part.sort("rank").head(max(args.tops)).to_dicts()
                for (d,), part in ranks.partition_by("trade_date", as_dict=True).items()
            }
            for top in args.tops:
                ctx.check_cancelled()
                token = pub.choice(
                    {
                        "pool": pool,
                        "top": top,
                        "buy_cost_rate": args.buy_cost_rate,
                        "sell_cost_rate": args.sell_cost_rate,
                    }
                )
                daily, frames = simulate(prices, signals, top, args)
                pub.account(token, daily, frames)
        run.report(days=len(prices), accounts=len(pub.choices))
        return pub
