# Bank Customer Churn Risk Lab

An educational machine-learning project that explores customer churn, compares classification models, and demonstrates calibrated churn-risk scoring in Streamlit.

## Dataset and privacy

The project was developed with a user-supplied CSV containing 10,000 customer records. It includes identifiers and surnames. **The raw or cleaned customer CSV is intentionally not included in this repository.** Place a local copy at `data/European_Bank.csv` or pass its path to the training script. The model code excludes CustomerId, Surname, and the constant Year field.

## Run locally

1. Create a Python environment and install dependencies:

       python -m venv .venv
       source .venv/bin/activate
       pip install -r requirements.txt

2. Train and evaluate models with the supplied CSV:

       python scripts/train_compare.py "/path/to/European_Bank.csv"

3. Launch the app:

       streamlit run app.py

The training script writes the selected model pipeline and evaluation outputs under `artifacts/` and `assets/model_evaluation/`.

## Modeling workflow

- Stratified train, validation, and test partitions (60% / 20% / 20%, seed 42).
- Five-fold stratified cross-validation on the training partition compares Logistic Regression, Decision Tree, Random Forest, Gradient Boosting, and XGBoost against a majority-class baseline.
- Preprocessing and the four requested engineered features are fitted inside model pipelines. Numeric fields are scaled for Logistic Regression; categories are one-hot encoded.
- The model with the highest mean cross-validation average precision is calibrated on training data. The validation partition selects an F1 demonstration threshold. The test partition is evaluated once.
- `feature_ablation_cv.csv` compares the engineered candidates against base fields using the selected model.

## Important limitations

This is a classroom demonstration, not a production banking model. The file is a single snapshot with no varying observation date or churn horizon, so random holdout scores do not establish future-period performance. The risk bands and validation F1 threshold are not bank-approved decision rules. Age and Gender are included for educational comparison; fairness, legal, and policy review is required before any operational use. A What-if score is not a causal effect.

## Main files

- `app.py` — individual risk calculator, model performance view, and batch scoring.
- `src/modeling.py` — feature engineering and preprocessing/model pipelines.
- `scripts/train_compare.py` — reproducible training, comparison, calibration, and evaluation.
- `artifacts/` — model and computed evaluation tables after training.
- `research/` — internship research paper.
- `docs/` — video scripts and submission notes.

## Submission assets and links

- Research paper: [PDF](research/Research_Paper.pdf) and [editable Markdown](research/Research_Paper.md).
- Project walkthrough: `videos/project_explanation_video.mp4` and its narration script.
- Internship experience/feedback video: a fill-in script template is provided. Replace it with truthful personal details before recording or generating a narrated version.
- GitHub and deployed-app URLs are not embedded here because they do not exist until the project is published from the student's account. Do not put the private customer CSV in a public repository.

To rebuild the research paper PDF, install `reportlab` and run `python scripts/build_research_pdf.py`. To rebuild the narrated project video, run `python scripts/build_project_video.py` on macOS with `say` and `ffmpeg` available; the generated narration is synthetic and should be disclosed as such.
