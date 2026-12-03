# Bank Churn Risk Lab web demo

This static companion presents the checked-in public benchmark results and lets a visitor inspect a CSV in their own browser.

## What it does

- Shows held-out model metrics, the saved cross-validation comparison, feature permutation results, and the selected validation cutoff.
- Reads a chosen CSV locally in the browser to summarize missing cells and churn rates by a selected field.
- Includes a small fictional CSV so the interface can be explored without customer data.

The static page does not run the trained model or send uploaded files to a server. For model risk scoring, use the Streamlit application in the repository root (app.py) with its model artifact. Both demos are educational and are not approved for customer decisions.

## Open locally

Open index.html in a modern browser. No build step is required.

## Public benchmark sources

- [Model metrics](../artifacts/model_metrics.json)
- [Cross-validation comparison](../artifacts/model_comparison_cv.csv)
- [Permutation importance](../artifacts/permutation_importance.csv)
- [Research paper](../research/Research_Paper.pdf)
