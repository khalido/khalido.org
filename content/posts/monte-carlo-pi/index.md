---
title: Finding Pi using Monte Carlo
summary: throwing darts at a circle to calculate pi
date: 2018-08-10
updated: 2026-12-25
tags:
  - algorithms
  - statistics
  - dataviz
  - python
---

Pi can be approximated by throwing darts at a circle in a square, and calculating the ratio of darts landing in the circle vs the square.

We figure out if the points are in the circle by using Pythagoras' theorem to calculate the distance of each point from the center. If the distance is greater than the radius of the circle, it's outside — and the ratio of the area of the circle divided by the area of the square gives us π/4.

<MonteCarloPiDemo />

So the estimate is pretty close! Neat, since all it took was some very simple maths and a random number generator.

:::ai
Updated December 2026 from the original 2018 Python notebook below into a live browser canvas — switch between **Full circle** (matching the original pandas/Matplotlib scatter plot) and **Quadrant** (matching the first `random.random()` loop), with a live convergence chart showing the `1/√n` error decay.
:::

<details class="appendix">
<summary>Appendix: Original 2018 Python notebook</summary>

First, we generate a bunch of throws by using `random.random()`. We are throwing darts in only the top right quadrant of the square, so the origin is the center of the square, and the diameter of the circle is 2:

```python
import math
import random

darths_thrown = 10000
throws = [[random.random(), random.random()] for i in range(darths_thrown)]

in_circle = 0
out_circle = 0

for throw in throws:
    if math.sqrt(throw[0] ** 2 + throw[1] ** 2) <= 1:
        in_circle += 1
    else:
        out_circle += 1

pi_estimate = in_circle / len(throws) * 4

print(f"estimate: {pi_estimate}")
print(f"actual: {math.pi}")
print(f"difference is {abs(pi_estimate - math.pi)}")
# estimate: 3.1232
# actual: 3.141592653589793
# difference is 0.018392653589792918
```

And the pandas + Matplotlib version, throwing darts across the full `2×2` square and colouring points by whether they land inside or outside the circle:

```python
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

df = pd.DataFrame(np.random.rand(darths_thrown, 2) * 2, columns=["x", "y"])


def is_in_circle(row):
    x = row["x"]
    y = row["y"]
    if math.sqrt((x - 1) ** 2 + (y - 1) ** 2) <= 1:
        return True
    else:
        return False


df["In_Circle"] = df.apply(is_in_circle, axis=1)

fig, ax = plt.subplots(figsize=(9, 9))
ax.set_title("Random darts!")
ax.scatter(
    df["x"],
    df["y"],
    c=[within and "blue" or "red" for within in df["In_Circle"]],
    alpha=0.4,
    s=25,
)

pi_estimate = df["In_Circle"].sum() / len(df) * 4
# -> 3.148 (difference: 0.006407)
```

</details>
