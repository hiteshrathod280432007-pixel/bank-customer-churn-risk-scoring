"""Preprocessing and model factories for the bank churn project."""

from __future__ import annotations

from typing import Iterable

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
try:
    from xgboost import XGBClassifier
    XGBOOST_AVAILABLE = True
    XGBOOST_IMPORT_ERROR = None
except Exception as exc:  # XGBoost is optional; some local runtimes lack OpenMP.
    XGBClassifier = None
    XGBOOST_AVAILABLE = False
    XGBOOST_IMPORT_ERROR = str(exc)


NUMERIC_FIELDS = [
    "CreditScore", "Age", "Tenure", "Balance", "NumOfProducts",
    "HasCrCard", "IsActiveMember", "EstimatedSalary",
]
CATEGORICAL_FIELDS = ["Geography", "Gender"]
MODEL_FIELDS = NUMERIC_FIELDS + CATEGORICAL_FIELDS
ENGINEERED_FIELDS = [
    "BalanceToSalaryRatio", "ProductDensity", "EngagementProductInteraction",
    "AgeTenureInteraction", "HasBalance",
]


class ChurnFeatureEngineer(BaseEstimator, TransformerMixin):
    """Add interpretable candidates; fitting stores train-fold age centering."""

    def __init__(self, features: Iterable[str] = ENGINEERED_FIELDS):
        self.features = tuple(features)

    def fit(self, X: pd.DataFrame, y=None):
        self.age_mean_ = float(pd.to_numeric(X["Age"]).mean())
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        out = X.copy()
        if "BalanceToSalaryRatio" in self.features:
            salary = pd.to_numeric(out["EstimatedSalary"], errors="coerce").replace(0, np.nan)
            out["BalanceToSalaryRatio"] = pd.to_numeric(out["Balance"], errors="coerce") / salary
        if "ProductDensity" in self.features:
            out["ProductDensity"] = pd.to_numeric(out["NumOfProducts"], errors="coerce") / (pd.to_numeric(out["Tenure"], errors="coerce") + 1)
        if "EngagementProductInteraction" in self.features:
            out["EngagementProductInteraction"] = pd.to_numeric(out["IsActiveMember"], errors="coerce") * pd.to_numeric(out["NumOfProducts"], errors="coerce")
        if "AgeTenureInteraction" in self.features:
            out["AgeTenureInteraction"] = (pd.to_numeric(out["Age"], errors="coerce") - self.age_mean_) * pd.to_numeric(out["Tenure"], errors="coerce")
        if "HasBalance" in self.features:
            out["HasBalance"] = pd.to_numeric(out["Balance"], errors="coerce").gt(0).astype(int)
        return out

    def get_feature_names_out(self, input_features=None):
        source = list(input_features) if input_features is not None else MODEL_FIELDS
        return np.asarray(source + [f for f in self.features if f not in source], dtype=object)


def build_pipeline(estimator, engineered_features: Iterable[str] = ENGINEERED_FIELDS, scale_numeric: bool = False) -> Pipeline:
    """Build a leakage-safe preprocessing/model pipeline."""
    engineered_features = tuple(engineered_features)
    numeric_fields = NUMERIC_FIELDS + list(engineered_features)
    numeric_steps = [("imputer", SimpleImputer(strategy="median"))]
    if scale_numeric:
        numeric_steps.append(("scaler", StandardScaler()))
    numeric_pipe = Pipeline(numeric_steps)
    categorical_pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ])
    preprocessor = ColumnTransformer([
        ("numeric", numeric_pipe, numeric_fields),
        ("categorical", categorical_pipe, CATEGORICAL_FIELDS),
    ], remainder="drop", verbose_feature_names_out=False)
    return Pipeline([
        ("feature_engineering", ChurnFeatureEngineer(engineered_features)),
        ("preprocess", preprocessor),
        ("model", estimator),
    ])


def model_candidates() -> dict[str, Pipeline]:
    """Fixed, modest baselines intended for a college comparison exercise."""
    candidates = {
        "Logistic Regression": (LogisticRegression(max_iter=2000, random_state=42), True),
        "Decision Tree": (DecisionTreeClassifier(max_depth=6, min_samples_leaf=30, random_state=42), False),
        "Random Forest": (RandomForestClassifier(n_estimators=250, min_samples_leaf=5, max_features="sqrt", n_jobs=1, random_state=42), False),
        "Gradient Boosting": (GradientBoostingClassifier(n_estimators=150, learning_rate=0.05, max_depth=2, random_state=42), False),
    }
    if XGBOOST_AVAILABLE:
        candidates["XGBoost"] = (XGBClassifier(n_estimators=180, max_depth=3, learning_rate=0.05, subsample=0.9, colsample_bytree=0.9,
                                               reg_lambda=1.0, eval_metric="logloss", n_jobs=1, random_state=42, verbosity=0), False)
    return {name: build_pipeline(model, scale_numeric=scale) for name, (model, scale) in candidates.items()}


def required_columns() -> list[str]:
    return MODEL_FIELDS
