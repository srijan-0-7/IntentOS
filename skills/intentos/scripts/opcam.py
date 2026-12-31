"""A person behind the camera. No Blender needed, no repeating pattern, and every frame can be worked out alone.
Operator: sees the subject late, guesses ahead, and corrects in small separate moves that are each a little wrong.
Shake: many unrelated frequencies that swell and fade.
  op = Operator(t0, t1, look, seed)   look(t) -> (unit direction, focal length in mm on a 36 mm frame)
  yaw, pitch = op(t)                  how far the camera misses, in radians; apply with turn(direction, (yaw, pitch))
  slow, fast = Shake(seed)(t)         seven channels each; use a few for angle and a few for position, scaled to the shot
Correction rate and delay (2.3 a second, 0.15 s) are starting values taken from summaries of tracking studies, not from the papers themselves.
General copy of the camera used in our canyon film."""
import math
import numpy as np


def mix(seed, low, high, count=44, slope=1.0):
    r = np.random.default_rng(seed)
    f = np.exp(r.uniform(np.log(low), np.log(high), count))
    a = f ** -slope * r.uniform(.5, 1.5, count)
    a /= math.sqrt((a ** 2).sum() / 2)
    p = r.uniform(0, 2 * math.pi, count)
    return lambda t: float((a * np.sin(2 * math.pi * f * t + p)).sum())


class Shake:
    def __init__(self, seed):
        self.slow = [mix(seed * 31 + i, .12, 1.8, 18, .6) for i in range(7)]
        self.fast = [mix(seed * 31 + 10 + i, 2, 14, 44, .9) for i in range(7)]
        self.gust = mix(seed * 31 + 20, .25, 1.4, 12, .3)

    def __call__(self, t):
        g = min(1.9, max(.25, .75 + .6 * self.gust(t)))
        return np.array([x(t) for x in self.slow]), np.array([x(t) for x in self.fast]) * g


class Operator:
    def __init__(self, t0, t1, look, seed, miss=.05, delay=.15, rate=2.3):
        """miss: the largest error, as a share of the picture width."""
        dt = 1 / 120
        T = np.arange(t0, t1 + dt, dt)
        seen = [look(min(x, t1 - 1e-4)) for x in T]
        d = np.array([v[0] for v in seen], float)
        fov = np.array([2 * math.atan(18 / v[1]) for v in seen])
        aim = np.stack([np.unwrap(np.arctan2(d[:, 1], d[:, 0])), np.arcsin(np.clip(d[:, 2], -1, 1))], 1)
        rate_of = np.gradient(aim, dt, axis=0)
        r = np.random.default_rng(seed)
        at, speed, goal, moves, next_look = aim[0].copy(), rate_of[0].copy(), rate_of[0].copy(), [], r.uniform(.05, .25)
        ease = lambda x: x ** 3 * (10 - 15 * x + 6 * x * x)
        done = lambda m, t: ease(min(1., max(0., (t - m[0]) / m[1])))
        E, late = np.zeros_like(aim), int(delay / dt)
        for i in range(len(T)):
            t = T[i] - t0
            E[i] = at - aim[i]
            if t >= next_look:
                j = max(0, i - late)
                k = max(0, j - 12)
                v = (aim[j] - aim[k]) / max(dt, (j - k) * dt) if j > k else rate_of[0]
                pending = sum(m[2] * (1 - done(m, t)) for m in moves)
                want = aim[j] + v * delay * r.uniform(.90, 1.07)
                goal = v
                moves = [m for m in moves if t < m[0] + m[1]] + [(t, r.uniform(.22, .36), (want - at - pending) * r.uniform(.85, 1.15, 2))]
                next_look = t + min(.8, max(.2, r.lognormal(math.log(1 / rate), .35)))
            speed = speed + (goal - speed) * dt / .07
            at = at + speed * dt + sum(m[2] * (done(m, t + dt) - done(m, t)) for m in moves)
        L = miss * fov[:, None] * np.array([1., .65])
        E = E * np.minimum(1., L.mean(0) * 1.1 / (np.percentile(abs(E), 92, axis=0) + 1e-9))
        self.T, self.E = T, 1.5 * L * np.tanh(E / L / 1.5)

    def __call__(self, t):
        return np.array([np.interp(t, self.T, self.E[:, k]) for k in (0, 1)])


def turn(direction, error):
    a = math.atan2(direction[1], direction[0]) + error[0]
    b = min(1.54, max(-1.54, math.asin(max(-1, min(1, direction[2]))) + error[1]))
    return np.array([math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)])
