# Methods and evaluation

Run all commands from the repository root.

## Live demo

To build a single offline HTML file, run `python build_monitor.py`. Open the resulting `MPM-Live.html` locally.

Open **web/monitor.html** for the live, entirely synthetic bedside simulator. It requires no installation. Choose **Gradual change**, select **300×** and watch about 16 seconds. The 20-minute mean follows the new state while the fixed and six-hour references continue to show a difference. Switch between steady, sudden change and SpO₂ loss. Pause and step to inspect individual minutes. Only the active bed advances. Switching beds preserves each simulation and its settings in memory. Restart course keeps the settings. Reload clears all changes.

**Clinician settings** accepts fictional condition notes and optional fixed reference values and tolerances for each measurement. There are no medically prescribed presets. Text is display-only. The default fixed reference is the first 20 minutes of nine simulated hours. Each minute the simulator compares the current value with this fixed reference and the means of the preceding 360 and 20 readings, excluding the current minute. Missing readings are skipped, with no reference shown for an empty window. The two rolling comparisons use independent demo tolerances. Changing the fixed settings never disables them. Review flags use absolute differences at or above the demo tolerance. These rules are illustrative and cannot indicate clinical safety.

The live view uses simulated signals and illustrative traces independent of the retrospective GRU study. The CSV includes the latest three hours of observations, references and flags including preloaded negative minutes. It omits free text. Run `node tests/monitor.test.js` to verify adaptation, isolation and missing-data behavior.

## Forecast setup

Open **web/forecasts.html** if the study has already been generated. Select a recording, signal and model. Play the replay or jump to a review episode. Export all held-out forecasts as CSV. Use **ICU recordings** to inspect source signals and **Simulator** to explore synthetic scenarios.

On a fresh Windows checkout install Python 3.10+ with NumPy, then double-click Load-ICU.cmd. The launcher prefers a project .venv if present. For a portable installation, run these commands from the project directory.

```sh
python -m pip install numpy
python icu.py --download
python forecast.py
```

The first download needs internet access. Rebuild from cached recordings with `python icu.py` and `python forecast.py`. Open web/forecasts.html again after the run finishes. Only open a trusted local copy of the project, as the generated icu-data/forecast.js contains the study data in JavaScript. No remote server is needed. Keep recordings, model files and exports local and observe source licensing.

## Forecast study

The initial run uses Barcelona recordings 6, 9 and 10. For each fold, train on two recordings and evaluate on the third. Recording identity does not guarantee unique patients. Each input contains 20 consecutive one-minute medians across HR, SpO₂, respiration, systolic and mean pressure. Targets are five minutes after the final input. End-of-track gaps are padded with missing values and incomplete inputs or targets are skipped. The dashboard uses zero-based elapsed minutes from the first supported observation.

Three NumPy GRUs use eight hidden units, a linear readout and 80 full-batch Adam updates with seed 42. The global model uses training-set normalization. The personal model subtracts the local 20-minute mean from inputs and targets. The change model uses the same centered input but forecasts offsets from the last observation. Scale parameters come from training records. Files fold_I_V.npz store weights and normalization for each held-out fold and variant. These are research checkpoints.

Pooled mean absolute errors on 325 overlapping origins from the three downloaded recordings follow. Lower values indicate closer forecasts. The change model was added after inspecting the first results, so this comparison is exploratory.

| Method | HR (bpm) | SpO₂ (points) | RR (/min) | SBP (mmHg) | Mean BP (mmHg) |
|---|---:|---:|---:|---:|---:|
| Last value | 0.663 | 0.458 | 1.248 | 0.249 | 0.348 |
| Rolling mean | 1.239 | 0.614 | 1.282 | 0.730 | 1.079 |
| Global GRU | 1.613 | 1.352 | 2.004 | 2.959 | 2.337 |
| Personal GRU | 1.350 | 0.622 | 1.465 | 0.980 | 1.122 |
| Change GRU | 1.646 | 0.911 | 1.623 | 1.125 | 0.946 |

Review episodes are descriptive. At each target compare the absolute five-minute change with the largest of 15 five-minute changes inside the input. Group consecutive exceedances within a signal. A flat history can flag even a tiny change. Flags are retrospective and independent of the GRU. They cannot justify suppressing alarms. Clinical context, individual outcomes, true alarms and representative event rates are unavailable in this sample.

Run `python -m unittest discover -s tests` for importer, causality and gradient checks. After generating the study run `node tests/study.test.js` for source alignment, error calculations, review navigation and CSV checks using a simulated DOM. Node is only needed for JavaScript tests.

## ICU recording viewer

On Windows run Load-ICU.cmd, or use Python 3.10+ and run `python icu.py --download`. The script attempts about 44 MB from PhysioNet, skips existing files and converts local records independently. Open web/index.html → ICU recordings and select an icu-data/*.json file. The original simulator stays separate. No files are uploaded. Never use this viewer for patient care.

For offline conversion put files in icu-data/ and run `python icu.py`. Links below lead to the original publishers. Keep their attribution and license terms with any derivatives.

- [Hospital Clínic de Barcelona surgical ICU recordings, v1.0.0](https://physionet.org/content/barcelona-sicu-signals/1.0.0/) (CC BY 4.0). From vitals/ use vitals_00006.vital, vitals_00009.vital and vitals_00010.vital. Floating-point HR, PLETH_SAT_O2, RR, SBP and BP_MEAN are summarized as minute medians from first supported observation. Sparse bins may contain just one reading. Missing minutes remain empty. The display compares a window with its preceding history without inferring diagnoses or patient identity.
- [PhysioNet / Computing in Cardiology Challenge 2015](https://physionet.org/content/challenge-2015/1.0.0/) (ODC-By 1.0). From training/ use both .hea and .mat for a103l, a104s and a105l. These three examples are all false asystole alarms, useful only for format checks. The reader supports 250 Hz, 16+24 WFDB records with standard gains and checksums. Only the first 300 seconds are shown. Labels are displayed separately from signals. Do not train or evaluate a classifier on this sample.

All six initial recordings were converted locally. Data files are excluded from git. If a cached download is corrupt, move that pair out of icu-data before retrying.

## Synthetic simulator

Open web/index.html in a modern browser. No installation, server or external requests required. Choose a simulated patient, context and scenario. Select a measurement, scrub or play the timeline, then change reference mode to compare the same observations. CSV export includes the displayed history from minute 20.

**Research simulation only.** No patient data, actionable alarm decisions, clinical predictions or device connections. The research flag indicates a mathematical deviation. A missing reading is excluded and marked incomplete. A low score cannot establish safety.

## Model
engine.js generates one-minute samples for 181 minutes. A seeded shared noise process correlates readings. The generator adds patient offsets, context-specific recovery curves and optional perturbations. Training averages changes from each subject's first 20 minutes across 40 independent expected courses per context. This lightweight forecasting baseline learns from observations without severity labels. The first 20 minutes must be complete and are assumed representative in this simulation.

Personalized mode adds the learned curve to the fixed patient anchor. Population mode uses constant population values. Both add 45% of the mean residual over the previous ten minutes when at least five observations exist. The maximum across signals of max(absolute forecast error, 0.75 × absolute reference error) divided by a fixed signal scale drives the demo flag at 3. All constants are illustrative. No clinical calibration or uncertainty estimation.

## Reproduce
Run `node tests/test.js` and `node tests/ui.test.js` with Node 24. The second test uses a simulated DOM. The first checks causality and dropout, then evaluates 300 held-out generated subjects (seeds 3000–3299). Training seeds are 1000–1119. Replay seeds are 201–204.

| Reference | Flagged unshifted minutes / 32,320 | Shifts flagged / 150 | Mean minutes to first flag |
|---|---:|---:|---:|
| Population | 8,560 | 150 | 4.94 |
| Personalized | 0 | 150 | 12.47 |

An event counts if any flag occurs from simulated onset through minute 180. A pre-existing flag can therefore count immediately. Dropout is a data quality issue and counted as unshifted. Both modes use the same generator as training, strong persistent shifts and bounded noise. The comparison changes both context and patient offset. It cannot establish alarm reduction or patient safety. Future research requires independent longitudinal data, clinician-reviewed events, patient-separated testing, detection deadlines and comparison at matched sensitivity.
