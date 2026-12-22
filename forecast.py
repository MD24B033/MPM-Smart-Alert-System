"""Offline, leave-one-recording-out five-minute forecasts. Requires NumPy."""
from pathlib import Path
import json
import numpy as np

DATA = Path(__file__).resolve().parent / 'icu-data'
KEYS = ['HR', 'PLETH_SAT_O2', 'RR', 'SBP', 'BP_MEAN']
WINDOW, HORIZON = 20, 5


class GRU:
    """Small single-layer recurrent model with full backpropagation through time."""
    def __init__(self, n=5, h=8):
        rng = np.random.default_rng(42)
        self.h = h
        self.params = [rng.normal(0, .16, (n+h+1, 2*h)),
                       rng.normal(0, .16, (n+h+1, h)),
                       rng.normal(0, .16, (h+1, n))]

    def forward(self, x):
        gate, candidate, out = self.params
        state = np.zeros((len(x), self.h))
        ones = np.ones((len(x), 1))
        cache = []
        for step in x.transpose(1, 0, 2):
            inputs = np.hstack((step, ones, state))
            z, r = np.split(1/(1+np.exp(-inputs @ gate)), 2, axis=1)
            gated = np.hstack((step, ones, r*state))
            g = np.tanh(gated @ candidate)
            cache.append((inputs, gated, state, z, r, g))
            state = z*state + (1-z)*g
        final = np.hstack((state, ones))
        return final @ out, (final, cache)

    def gradients(self, x, y):
        pred, (final, cache) = self.forward(x)
        gate, candidate, out = self.params
        d = 2*(pred-y)/y.size
        dh = d @ out[:-1].T
        dgates, dcandidate = np.zeros_like(gate), np.zeros_like(candidate)
        for inputs, gated, state, z, r, g in reversed(cache):
            dn = dh*(1-z)*(1-g*g)
            dcandidate += gated.T @ dn
            drh = dn @ candidate[-self.h:].T
            dz = dh*(state-g)*z*(1-z)
            dr = drh*state*r*(1-r)
            da = np.hstack((dz, dr))
            dgates += inputs.T @ da
            dh = dh*z + drh*r + da @ gate[-self.h:].T
        return [dgates, dcandidate, final.T @ d]

    def train(self, x, y):
        m = [np.zeros_like(p) for p in self.params]
        v = [np.zeros_like(p) for p in self.params]
        for t in range(1, 81):
            for i, grad in enumerate(self.gradients(x, y)):
                m[i] = .9*m[i]+.1*grad
                v[i] = .999*v[i]+.001*grad**2
                self.params[i] -= .015*(m[i]/(1-.9**t))/(np.sqrt(v[i]/(1-.999**t))+1e-8)
        return self


def matrix(record):
    channels = record['channels']
    length = max(len(channels[k]) for k in KEYS)
    data = np.full((length, len(KEYS)), np.nan)
    for j, key in enumerate(KEYS):
        data[:len(channels[key]), j] = channels[key]
    return data


def windows(data):
    # Origin t is the last observed minute. Only evaluate complete inputs and targets.
    times = np.arange(WINDOW-1, len(data)-HORIZON)
    x = data[times[:, None] + np.arange(1-WINDOW, 1)]
    y = data[times+HORIZON]
    valid = np.isfinite(x).all(axis=(1, 2)) & np.isfinite(y).all(axis=1)
    return times[valid], x[valid], y[valid]


def fit_predict(train, test, personal, delta=False):
    x, y = train
    center = x.mean(axis=(0, 1))
    reference = x.mean(axis=1) if personal else center
    origin = reference[:, None, :] if personal else center
    scale = np.maximum((x-origin).std(axis=(0, 1)), .1)
    model = GRU().train((x-origin)/scale, (y-(x[:, -1] if delta else reference))/scale)
    base = test.mean(axis=1) if personal else center
    z = (test-(base[:, None, :] if personal else center))/scale
    return (test[:, -1] if delta else base) + model.forward(z)[0]*scale, model, center, scale


def run():
    records = [json.loads(p.read_text()) for p in sorted(DATA.glob('vitals_*.json'))]
    if len(records) < 3:
        raise SystemExit('Import at least three Barcelona records first.')
    sets = [windows(matrix(r)) for r in records]
    if any(not len(t) for t, _, _ in sets):
        raise SystemExit('Each recording needs complete history and target samples.')
    results, errors = [], {}
    for i, (times, test, target) in enumerate(sets):
        name = records[i]['record']
        print('Holding out', name, len(times), 'forecast origins', flush=True)
        train = tuple(np.concatenate([s[k] for j, s in enumerate(sets) if j != i]) for k in (1, 2))
        estimates = {'Last value': test[:, -1], 'Rolling mean': test.mean(axis=1)}
        for variant, label in enumerate(['Global GRU', 'Personal GRU', 'Change GRU']):
            personal = variant != 0
            pred, model, center, scale = fit_predict(train, test, personal, variant == 2)
            estimates[label] = pred
            np.savez(DATA / f'fold_{i}_{variant}.npz', *model.params,
                     center=center, scale=scale, held_out=name, personal=personal, label=label)
        for label, pred in estimates.items():
            errors.setdefault(label, []).append(abs(pred-target))
        recent = abs(test[:, HORIZON:] - test[:, :-HORIZON]).max(axis=1)
        results.append(dict(id=name, times=times.tolist(), actual=target.tolist(), recent=recent.tolist(),
                            forecasts={k: v.round(5).tolist() for k, v in estimates.items()}))
    scores = {k: np.concatenate(e).mean(axis=0).round(4).tolist() for k, e in errors.items()}
    print('Pooled mean absolute errors', KEYS, scores)
    report = dict(keys=KEYS, window=WINDOW, horizon=HORIZON, records=results, scores=scores)
    # Only generated numeric arrays and display strings. Escape HTML delimiters.
    payload = json.dumps(report, allow_nan=False).replace('<', '\\u003c')
    dest = DATA / 'forecast.js'
    tmp = dest.with_suffix('.tmp')
    tmp.write_text('window.study = '+payload+';', encoding='utf-8')
    tmp.replace(dest)


if __name__ == '__main__':
    run()
