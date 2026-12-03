# Predictive Modeling and Risk Scoring for Bank Customer Churn

**An exploratory machine-learning study and Streamlit demonstration**  
Prepared 3 December 2026

## Abstract

This project analyzes a supplied bank-customer churn dataset and builds an educational risk-scoring demonstration. The file contains 10,000 records, 14 columns, and a binary outcome named Exited. There are 2,037 churned customers (20.37%). The initial quality review found no missing cells, exact duplicate rows, or repeated customer IDs. Exploratory analysis found higher churn among customers aged 40–59, customers in Germany, inactive members, and some product-count groups. Product count was nonlinear: churn was lowest for two products and much higher for three or four, with smaller group sizes in the latter categories.

Five classification approaches were compared using stratified five-fold cross-validation on training data. XGBoost had the highest mean average precision (0.703) and was selected for the final demonstration. After sigmoid probability calibration, it achieved ROC-AUC 0.868, average precision 0.716, precision 0.651, recall 0.627, and F1-score 0.638 on a 2,000-row random test set at a validation-selected threshold of 0.293. These results estimate performance on a similar snapshot; the dataset has no varying observation date or churn horizon and cannot support temporal validation. The app is therefore an educational demonstration, not a production banking system.

## 1. Introduction

Customer churn analysis can help a bank identify service areas to investigate and plan retention experiments. Predictive risk scores can support prioritization only when the target, feature timing, evaluation method, and operational costs are clear. A model score is not a cause of churn, and a customer group’s historical churn rate is not an individual probability.

The project asks: what patterns in this file are associated with churn, how do several common classifiers compare, and how can a beginner-friendly app demonstrate model-based scoring? The project does not estimate causal campaign impact or financial value.

## 2. Dataset

The source is the user-provided European_Bank (1).csv. It has 10,000 rows and 14 columns. The target is Exited, where 1 means churned and 0 means retained. The file includes Year, a field not listed in the project brief; all 10,000 records have Year=2025. The remaining fields are CustomerId, Surname, CreditScore, Geography, Gender, Age, Tenure, Balance, NumOfProducts, HasCrCard, IsActiveMember, and EstimatedSalary.

CustomerId is unique, and the file has no missing cells or exact duplicate rows. Geography contains France, Germany, and Spain. Gender contains Female and Male. Balance is zero for 3,617 rows (36.17%); these values were kept as valid observed values. Surname contains a question mark in 92 rows, possibly reflecting text-encoding loss. CustomerId, Surname, and the constant Year were excluded from model inputs. The raw and cleaned customer-level CSV files are not included in the public project repository.

The target is imbalanced but not extremely sparse: 20.37% of rows are churned. A classifier predicting every customer as retained would obtain 79.63% accuracy on the full dataset while detecting no churners. Accuracy is therefore reported with class-aware measures.

## 3. Exploratory analysis

Rates below use customers in each segment as the denominator. Age 50–59 had a 56.0% churn rate (487 of 869), age 40–49 had 30.8% (806 of 2,618), and age 60–69 had 35.2% (132 of 375). The 70+ bands were small, so their rates are uncertain.

Germany had a 32.4% churn rate (814 of 2,509), while France and Spain had rates of 16.2% and 16.7%. Inactive members had a 26.9% rate (1,302 of 4,849), compared with 14.3% among active members (735 of 5,151). Female customers had a higher observed group rate than male customers (25.1% versus 16.5%); this is a fairness-sensitive association and not a basis for less favorable service.

Product-count rates were non-monotonic: 27.7% for one product, 7.6% for two, 82.7% for three, and 100% for four. The three- and four-product groups had 266 and 60 customers respectively. Validate product definitions and the small high-rate segments before using them in a business process.

Credit-score rates were relatively close across bands (19.5%–23.7%). Tenure rates ranged from 17.2% to 23.0% across values 0–10. Estimated-salary quintiles ranged from 20.0% to 21.6%. Zero-balance customers had a 13.8% churn rate; positive-balance quartiles ranged from 20.6% to 27.4% without a steady increase by balance. These patterns are descriptive, not causal.

## 4. Methods

### Data preparation and feature engineering

The modeling target was Exited. Inputs were CreditScore, Geography, Gender, Age, Tenure, Balance, NumOfProducts, HasCrCard, IsActiveMember, and EstimatedSalary. Numeric missing values were configured for median imputation and categories for most-frequent imputation, although the current source contains no missing inputs. Geography and Gender were one-hot encoded. Numeric inputs were scaled for Logistic Regression. Preprocessing was fit inside each training pipeline. CustomerId, Surname, Year, and Exited were excluded from features.

The following candidates were added inside the training pipeline: BalanceToSalaryRatio = Balance / EstimatedSalary; ProductDensity = NumOfProducts / (Tenure + 1); EngagementProductInteraction = IsActiveMember × NumOfProducts; AgeTenureInteraction = (Age − training-fold mean Age) × Tenure; and HasBalance = 1 when Balance > 0, otherwise 0. The +1 in ProductDensity keeps zero-tenure records defined and is a modeling convention, not an observed exposure duration. Salary has no zero values, but the ratio has a long tail, so this feature remains a candidate for ablation rather than an assumed improvement.

### Splitting and model comparison

The rows were divided using stratified random partitions: 6,000 training, 2,000 validation, and 2,000 test records, with random seed 42. Five-fold stratified cross-validation on the training partition compared a majority-class baseline, Logistic Regression, Decision Tree, Random Forest, Gradient Boosting, and XGBoost. Candidate hyperparameters were set to reasonable fixed starting values; this was not an exhaustive hyperparameter search.

Model selection used mean cross-validation average precision. The selected pipeline was calibrated with sigmoid calibration using training folds. A classification threshold was selected by maximizing F1 on the validation set. The final test set was used once to report held-out results. Stratification preserves approximate class proportions across folds; it does not address time drift. [4]

### Evaluation measures

The comparison reports ROC-AUC, average precision (the area under the precision-recall curve as computed by scikit-learn), and F1 at 0.50 for cross-validation. The final test report adds precision, recall, accuracy, Brier score, log loss, and a confusion matrix at the validation-selected threshold. Precision-recall metrics are informative when positive outcomes are less common; ROC-AUC summarizes ranking across false-positive rates, but neither is a probability calibration check. [1, 2, 4]

The app also reports calibration by probability band and a calibration plot. A probability of 0.70 should be interpreted as a 70% frequency only if calibration remains reliable for the target population and period. Calibration methods map model scores to observed outcome rates; the calibration set must be separate from final test evaluation. [5]

## 5. Results

### Cross-validation comparison

| Model | Mean CV ROC-AUC | Mean CV average precision | Mean CV F1 at 0.50 |
|---|---:|---:|---:|
| XGBoost | 0.863 | 0.703 | 0.577 |
| Gradient Boosting | 0.856 | 0.692 | 0.564 |
| Random Forest | 0.850 | 0.683 | 0.557 |
| Decision Tree | 0.828 | 0.621 | 0.541 |
| Logistic Regression | 0.761 | 0.469 | 0.312 |
| Majority baseline | 0.500 | 0.204 | 0.000 |

XGBoost ranked first by mean cross-validation average precision among these fixed configurations. Its mean CV average-precision standard deviation was 0.020, compared with 0.019 for Gradient Boosting and 0.024 for Random Forest. This comparison does not prove that XGBoost is universally best; different tuning, data, or a later time period could change the ranking. The majority baseline average precision of 0.204 is close to the training churn prevalence.

### Held-out test results

The selected, sigmoid-calibrated XGBoost pipeline was evaluated on 2,000 test records, of which 20.35% were churned. At the threshold of 0.293 selected on validation data, results were: accuracy 85.55%, precision 65.05%, recall 62.65%, F1 0.638, ROC-AUC 0.868, average precision 0.716, Brier score 0.100, and log loss 0.335.

| Actual / predicted | Predicted retained | Predicted churned |
|---|---:|---:|
| Retained | 1,456 | 137 |
| Churned | 152 | 255 |

The model identified 255 of 407 test churners and missed 152. It flagged 392 customers, of whom 255 were churners. The classification threshold is a demonstration choice based on maximum validation F1; it is not optimized for campaign cost, contact capacity, or customer value.

Test-set risk bands were broadly ordered: the Low band (below 10%) had a mean score of 6.8% and observed churn of 4.5% (n=1,070); Watch (10% to below 20%) had a mean score of 13.9% and observed churn of 17.4% (n=430); Elevated (20% to below 40%) had a mean score of 28.6% and observed churn of 34.7% (n=196); Priority (40% or above) had a mean score of 72.4% and observed churn of 71.1% (n=304). The Elevated band underpredicted its observed test rate, so the bands should not be treated as perfectly calibrated.

![Held-out model evaluation](../assets/model_evaluation/heldout_model_evaluation.png)

### Feature ablation

For the selected XGBoost configuration, five-fold CV average precision was 0.705 with base fields only and 0.703 with all four requested engineered features plus the HasBalance indicator. The difference was small relative to fold-to-fold variability, and the engineered bundle did not improve the mean result. Removing ProductDensity slightly improved the engineered bundle (0.704); results for the other single-feature removals changed by less than 0.002. These checks do not demonstrate reliable incremental value for the engineered features. Keep the simpler base-feature model as a serious comparison and retest on later data.

Validation-set permutation importance ranked Age and NumOfProducts highest, followed by IsActiveMember, Geography, and Balance. Permutation importance is a measure of how much model score changes when an input is shuffled; it is not evidence that changing an input causes churn.

## 6. Streamlit application

The app demonstrates three workflows: an individual customer risk calculator, a model-performance dashboard with CV results and test-set plots, and session-only batch scoring for an uploaded CSV. It displays probability bands separately from the classifier threshold and states that what-if results are model scenarios, not causal effects. The raw customer dataset is excluded from the project repository. Public deployment should keep the educational and data-privacy limitations visible.

## 7. Discussion and practical recommendations

The model comparison suggests that the dataset contains nonlinear patterns that a tree-boosting method can rank better than the tested linear baseline. Age and product count dominate permutation importance in this split. The product-count result merits record and product-definition checks, especially for the 60 four-product customers. Inactivity is a practical re-engagement hypothesis: inactive members are 63.9% of churners in the source file, but the observed association does not estimate how much an intervention would reduce churn.

A bank could test re-engagement, investigate country-specific customer journeys, and review product fit using randomized holdout groups. Measure incremental retention at a defined horizon, cost per retained customer, complaints, and opt-outs. Do not use age or gender alone to determine customer treatment. Review model calibration and errors across relevant groups and obtain legal and policy review before operational use.

Four score bands (below 10%, 10%–20%, 20%–40%, and 40% or above) are used as provisional dashboard labels. They are not validated business cutoffs. Thresholds should be chosen using outreach capacity, intervention cost and benefit, and the impact of false positives and false negatives.

## 8. Limitations

The dataset has no varying timestamp, no churn-event date, and no explicit prediction horizon. Year is constant at 2025. Therefore, the random test split cannot show whether the model predicts future churn before it occurs; temporal validation requires dated snapshots and outcomes. The sample’s origin and representativeness are undocumented. Observational associations cannot establish cause. The model uses age and gender for an educational exercise and would need fairness, legal, and policy review. The model comparison used fixed starting hyperparameters, a single random seed, and one test split, so the metrics have sampling uncertainty and should not be interpreted as production guarantees. The balance-to-salary ratio is highly skewed. The default F1 threshold does not reflect a bank's costs or outreach capacity.

## 9. Conclusion

This project provides a reproducible EDA, compares five named classifiers plus a majority baseline, and demonstrates a calibrated XGBoost churn score in a Streamlit app. On this single random holdout, the selected pipeline achieved ROC-AUC 0.868 and average precision 0.716, with a validation-selected F1 threshold yielding precision 0.651 and recall 0.627. The four requested engineered features did not improve the selected model’s cross-validation average precision as a group. These results support an educational prototype and further data collection, not a claim of deployment readiness. Time-stamped customer snapshots and later outcomes are necessary for a proper early-warning evaluation.

## References

1. Saito, T., & Rehmsmeier, M. (2015). The precision-recall plot is more informative than the ROC plot when evaluating binary classifiers on imbalanced datasets. *PLOS ONE, 10*(3), e0118432. https://doi.org/10.1371/journal.pone.0118432
2. Fawcett, T. (2006). An introduction to ROC analysis. *Pattern Recognition Letters, 27*(8), 861–874. https://doi.org/10.1016/j.patrec.2005.10.010
3. Chen, T., & Guestrin, C. (2016). XGBoost: A scalable tree boosting system. In *Proceedings of the 22nd ACM SIGKDD International Conference on Knowledge Discovery and Data Mining* (pp. 785–794). https://doi.org/10.1145/2939672.2939785
4. scikit-learn developers. (2026). Cross-validation and stratified folds. *scikit-learn User Guide*. https://scikit-learn.org/stable/modules/cross_validation.html
5. scikit-learn developers. (2026). Probability calibration. *scikit-learn User Guide*. https://scikit-learn.org/stable/modules/calibration.html

## Reproducibility

Source code, exact split seed, fixed model settings, dependency versions, and computed outputs are included in the accompanying project folder. Run `python scripts/train_compare.py "/path/to/European_Bank.csv"` and then `streamlit run app.py`. The customer-level source file is intentionally not stored in the repository.
