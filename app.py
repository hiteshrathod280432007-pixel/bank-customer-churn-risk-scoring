from __future__ import annotations

import json
from pathlib import Path

import joblib
import pandas as pd
import streamlit as st

from src.modeling import MODEL_FIELDS


ROOT = Path(__file__).resolve().parent
ARTIFACTS = ROOT / "artifacts"
MODEL_PATH = ARTIFACTS / "churn_risk_pipeline.joblib"
METRICS_PATH = ARTIFACTS / "model_metrics.json"
CV_PATH = ARTIFACTS / "model_comparison_cv.csv"
IMPORTANCE_PATH = ARTIFACTS / "permutation_importance.csv"
EVALUATION_PLOT = ROOT / "assets" / "model_evaluation" / "heldout_model_evaluation.png"

st.set_page_config(page_title="Bank Churn Risk Lab", page_icon="📊", layout="wide")


@st.cache_resource
def load_bundle():
    bundle = joblib.load(MODEL_PATH)
    with METRICS_PATH.open(encoding="utf-8") as handle:
        metrics = json.load(handle)
    return bundle, metrics


def risk_band(probability: float) -> str:
    if probability < 0.10:
        return "Low"
    if probability < 0.20:
        return "Watch"
    if probability < 0.40:
        return "Elevated"
    return "Priority"


st.title("Bank Customer Churn Risk Lab")
st.caption("Educational internship project | Predictive scores are demonstrations, not banking decisions.")
st.warning(
    "This model was trained on a single static dataset and evaluated with a random holdout. "
    "It has no time-based validation and is not approved for real customer decisions. "
    "Do not upload customer-identifiable information to a public demo."
)

if not MODEL_PATH.exists() or not METRICS_PATH.exists():
    st.error("Model artifacts are missing. Run scripts/train_compare.py with the provided CSV first.")
    st.stop()

bundle, metrics = load_bundle()
model = bundle["model"]
metadata = bundle["metadata"]
threshold = float(metadata["operating_threshold"])

tab_calculator, tab_performance, tab_batch = st.tabs(["Risk calculator", "Model performance", "Batch scoring"])

with tab_calculator:
    st.subheader("Explore one customer profile")
    st.write("Change the inputs to see how the trained model score changes. This is a model scenario, not proof that changing an input will change a customer's behavior.")
    with st.form("customer_profile"):
        col1, col2, col3 = st.columns(3)
        with col1:
            age = st.slider("Age", 18, 92, 40)
            credit = st.slider("Credit score", 350, 850, 650)
            geography = st.selectbox("Geography", ["France", "Germany", "Spain"])
            gender = st.selectbox("Gender", ["Female", "Male"])
        with col2:
            tenure = st.slider("Years with the bank", 0, 10, 5)
            products = st.select_slider("Number of products", options=[1, 2, 3, 4], value=2)
            active = st.toggle("Active member", value=True)
            has_card = st.toggle("Has credit card", value=True)
        with col3:
            balance = st.number_input("Balance", min_value=0.0, max_value=300000.0, value=90000.0, step=1000.0)
            salary = st.number_input("Estimated salary", min_value=0.0, max_value=250000.0, value=100000.0, step=1000.0)
        submitted = st.form_submit_button("Calculate demonstration score", type="primary")

    if submitted:
        profile = pd.DataFrame([{
            "CreditScore": credit, "Age": age, "Tenure": tenure, "Balance": balance,
            "NumOfProducts": products, "HasCrCard": int(has_card), "IsActiveMember": int(active),
            "EstimatedSalary": salary, "Geography": geography, "Gender": gender,
        }], columns=MODEL_FIELDS)
        probability = float(model.predict_proba(profile)[0, 1])
        band = risk_band(probability)
        a, b, c = st.columns(3)
        a.metric("Estimated churn probability", f"{probability:.1%}")
        b.metric("Demonstration risk band", band)
        c.metric("Flag at validation F1 threshold", "Yes" if probability >= threshold else "No", help=f"Threshold selected on validation data: {threshold:.3f}")
        st.progress(min(max(probability, 0.0), 1.0))
        st.caption(f"Model: {metadata['name']} | Threshold: {threshold:.3f} | Risk bands are provisional and not business-approved.")

with tab_performance:
    st.subheader("How the model performed on a held-out sample")
    st.write("The final test partition was not used to fit the model or choose its threshold. This random split measures performance on a similar snapshot; it does not prove future performance.")
    cols = st.columns(5)
    for col, label, key in zip(cols, ["ROC-AUC", "PR-AUC", "Precision", "Recall", "F1"],
                               ["roc_auc", "pr_auc_average_precision", "precision", "recall", "f1"]):
        col.metric(label, f"{metrics[key]:.3f}")
    st.caption(f"Selected model: {metrics['selected_model']} | Demonstration threshold: {threshold:.3f} | Test rows: {metrics['test_rows']:,} of {metrics['dataset_rows']:,}")
    st.write(f"Confusion matrix counts at this threshold: {metrics['true_negative']:,} retained correctly identified; {metrics['false_positive']:,} false churn flags; {metrics['false_negative']:,} missed churners; {metrics['true_positive']:,} churners identified.")
    st.write(f"Brier score: {metrics['brier_score']:.3f}. Lower is better, but review the calibration curve as well.")
    if EVALUATION_PLOT.exists():
        st.image(str(EVALUATION_PLOT), caption="ROC, precision-recall, calibration, and confusion matrix on the test partition.", use_container_width=True)
    if CV_PATH.exists():
        st.markdown("**Candidate comparison (training cross-validation)**")
        st.dataframe(pd.read_csv(CV_PATH).round(3), use_container_width=True, hide_index=True)
    if IMPORTANCE_PATH.exists():
        st.markdown("**Global validation-set permutation importance**")
        st.caption("Importance is how much the validation score changes when one input is shuffled. It does not show cause.")
        importance = pd.read_csv(IMPORTANCE_PATH).sort_values("average_precision_drop_mean", ascending=True)
        st.bar_chart(importance.set_index("feature")["average_precision_drop_mean"])

with tab_batch:
    st.subheader("Score a CSV in this session")
    st.caption("Upload is processed in memory and is not written by this app. Use a de-identified file for a public demonstration. Required input columns: " + ", ".join(MODEL_FIELDS))
    uploaded = st.file_uploader("Choose a CSV", type=["csv"], key="batch_csv")
    if uploaded is not None:
        try:
            incoming = pd.read_csv(uploaded)
            missing = sorted(set(MODEL_FIELDS) - set(incoming.columns))
            if missing:
                st.error("Missing required model fields: " + ", ".join(missing))
            elif len(incoming) == 0:
                st.info("The uploaded file has no rows.")
            else:
                clean_input = incoming[MODEL_FIELDS].copy()
                probabilities = model.predict_proba(clean_input)[:, 1]
                results = pd.DataFrame({
                    "row_number": range(1, len(incoming) + 1),
                    "churn_probability": probabilities,
                    "risk_band": [risk_band(float(p)) for p in probabilities],
                    "flag_at_validation_threshold": probabilities >= threshold,
                })
                st.dataframe(results.head(100), use_container_width=True, hide_index=True)
                st.download_button("Download scores CSV", results.to_csv(index=False).encode("utf-8"),
                                   file_name="churn_risk_scores.csv", mime="text/csv")
                st.caption(f"Showing up to 100 of {len(results):,} results. The scores are model outputs, not causal effects or approved decisions.")
        except Exception as exc:
            st.error(f"Could not score this file: {exc}")

st.divider()
st.caption("Dataset: user-supplied 10,000-row snapshot. Customer identifiers and surnames were excluded from model inputs. No time field varies, so temporal validation remains outstanding.")
