# MPM Smart Alert System

A moving average can hide a gradual change in vital signs as it catches up with the signal. MPM shows this effect by comparing a fixed reference with 20-minute and six-hour averages. A separate study evaluates five-minute forecasts on ICU recordings.

**Research and education only.** The live monitor uses synthetic data. Its flags are unvalidated and must not guide patient care.

| Goal | Start here |
| --- | --- |
| Try the live demo offline | Download or clone the repository, then open [web/monitor.html](web/monitor.html) in a browser. |
| Compare simulated recovery trajectories | Open [web/index.html](web/index.html). |
| Replay recorded data | Follow the [setup instructions](docs/methods.md#forecast-setup) before opening [web/forecasts.html](web/forecasts.html). |
| Read the findings | [Research paper](docs/MPM-Paper.pdf) · [Project report](docs/MPM-Report.pdf) |

## Try it in 20 seconds

Open **web/monitor.html**, select **Gradual change**, and set the speed to **300x**. Watch the 20-minute average follow the changing signal. Pause to compare it with the six-hour average and the fixed reference. Choose **SpO2 signal loss** to see how the monitor handles missing readings.

## What the experiments showed

- **Simulated monitoring.** Across 300 simulated subjects, personalized references flagged fewer unshifted minutes than population references (0 versus 8,560 out of 32,320). The trade-off was slower detection of simulated shifts, averaging 12.47 versus 4.94 minutes. Training and testing used the same simulator.
- **Five-minute forecasting.** On 325 overlapping windows from three ICU recordings, carrying the last measurement forward gave the lowest pooled mean absolute error for all five signals. Centering on each window improved the GRU over global normalization. These exploratory results do not establish clinical effectiveness.

See [methods, data sources and full results](docs/methods.md) for the evaluation design, limitations and setup instructions.

## Run locally

The browser demos use plain JavaScript and work offline. The optional forecasting study requires Python 3.10+, NumPy and an initial download from PhysioNet.

```sh
python -m pip install numpy
python icu.py --download
python forecast.py
```

Open **web/forecasts.html** after training. Windows users can also run **Load-ICU.cmd** after installing NumPy. Recordings, checkpoints and forecast exports stay local.

## Tests

With NumPy installed and Node.js 24 available, run these checks without downloading any recordings.

```sh
python -m unittest discover -s tests
node tests/test.js
node tests/ui.test.js
node tests/monitor.test.js
```

After generating forecasts, run `node tests/study.test.js` to check alignment with the recordings and CSV export. Run `python build_monitor.py` to package the demo as a standalone HTML file.
