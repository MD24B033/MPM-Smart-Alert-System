import unittest
import numpy as np
from forecast import GRU, windows, matrix, KEYS


class ForecastTest(unittest.TestCase):
    def test_time_order(self):
        data = np.arange(200.).reshape(40, 5)
        times, inputs, targets = windows(data)
        self.assertEqual(times.tolist(), list(range(19, 35)))
        np.testing.assert_array_equal(inputs[0], data[:20])
        np.testing.assert_array_equal(targets[0], data[24])
        data[20:] += 200
        np.testing.assert_array_equal(windows(data)[1][0], inputs[0])

    def test_missing_and_short_channels(self):
        data = matrix(dict(channels={k: [0.]*(26 if j else 25) for j, k in enumerate(KEYS)}))
        self.assertEqual(windows(data)[0].tolist(), [19])
        data[0, 0] = np.nan
        self.assertFalse(len(windows(data)[0]))

    def test_backprop(self):
        rng = np.random.default_rng(9)
        model = GRU(n=2, h=3)
        x, y = rng.normal(size=(4, 5, 2)), rng.normal(size=(4, 2))
        grads = model.gradients(x, y)
        def loss():
            return np.mean((model.forward(x)[0]-y)**2)
        for p, grad in zip(model.params, grads):
            for idx in np.ndindex(p.shape):
                original = p[idx]
                p[idx] = original+1e-5
                hi = loss()
                p[idx] = original-1e-5
                lo = loss()
                p[idx] = original
                self.assertAlmostEqual(grad[idx], (hi-lo)/2e-5, places=7)


if __name__ == '__main__':
    unittest.main()
