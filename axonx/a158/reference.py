"""Qlib Alpha158 reference, parameter presets and AxonX workflow differences.

AxonX executes the workflow with Polars features and LightGBM models.
The reference is examples/benchmarks/LightGBM/workflow_config_lightgbm_Alpha158.yaml
and its Alpha158 handler at Qlib commit 54355232463878d2eebb91fe0ee5fa7fa1f5976c.
"""

QLIB_REFERENCE = {
    "repository": "microsoft/qlib",
    "commit": "54355232463878d2eebb91fe0ee5fa7fa1f5976c",
    "workflow": "examples/benchmarks/LightGBM/workflow_config_lightgbm_Alpha158.yaml",
}

# Qlib aliases colsample_bytree/subsample are represented by their canonical
# LightGBM names. Its workflow does not enable subsample_freq, so bagging stays
# disabled even with subsample < 1. The qlib preset uses bagging_freq=0.
QLIB_PARAMETERS = {
    "learning_rate": 0.2,
    "num_leaves": 210,
    "max_depth": 8,
    "feature_fraction": 0.8879,
    "bagging_fraction": 0.8789,
    "bagging_freq": 0,
    "lambda_l1": 205.6999,
    "lambda_l2": 580.9768,
}

DEVIATIONS = {
    "universe": "Shanghai and Shenzhen securities. Training uses signal-buyable rows.",
    "features": "The 158 features skip missing high and low observations when locating extrema.",
    "data": "Tushare prices and volumes adjusted for corporate actions.",
    "label": "Signal close to the next market close, with daily rank or cross-sectional Z-score.",
    "training": "Trim tails and use the last 10% of training dates for early stopping before refitting.",
    "execution": "The same-close proxy does not guarantee a fill after the close.",
    "limits": "Board-specific daily price limits with a historical fallback.",
    "strategy": "Independent TopN ledgers for the full universe and CSI 300 constituents.",
    "evaluation": "Net equity after transaction costs, compounded across trading days.",
}
