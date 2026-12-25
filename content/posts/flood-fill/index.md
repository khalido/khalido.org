---
title: Floodfill algorithm
date: 2018-08-10
updated: 2026-12-25
tags:
  - algorithms
  - dataviz
  - python
---

Flood Fill is a way to visit every point in a bounded region. This makes it useful for many purposes. In this post I implement the "bucket fill" flood fill algo.

<FloodFillDemo />

:::ai
Updated December 2026 from the original 2018 Python/NumPy notebook below (which ran recursive `flood_fill(x, y, old, new)` on a `128×128` array and saved Matplotlib snapshots every 100 regions). The browser canvas above uses an iterative queue/stack traversal (switchable between **BFS** wave and **DFS** depth-first, 4-way or 8-way) so large contiguous regions near the ~59% site-percolation threshold never overflow the call stack.
:::

<details class="appendix">
<summary>Appendix: Original 2018 Python notebook</summary>

First up generating a grid to flood fill:

```python
import numpy as np
import matplotlib.pyplot as plt

fill = np.random.randint(0, 2, size=(128, 128), dtype="int")
plt.imshow(fill)
```

The below function is a recursive implementation of flood fill - it will flood fill a single region from 1 val to another:

```python
def flood_fill(x, y, old, new):
    """takes in a x,y position from where to flood fill, the old val to change from and the new val
    to change too, and then does so on a to_fill array"""

    if fill[x][y] != old or fill[x][y] == new:
        return

    fill[x][y] = new

    max_x = len(fill) - 1
    max_y = len(fill) - 1

    if x > 0:  # go left
        flood_fill(x - 1, y, old, new)

    if x < max_x:  # go right
        flood_fill(x + 1, y, old, new)

    if y > 0:  # go down
        flood_fill(x, y - 1, old, new)

    if y < max_y:  # go up
        flood_fill(x, y + 1, old, new)
```

Here, I flood fill the `fill`, converting all the `1`'s to `8`'s:

```python
region_count = 0

imagelist = list()
imagelist.append(fill)

for i in range(len(fill)):
    for j in range(len(fill[0])):
        if fill[i][j] == 1:
            flood_fill(i, j, 1, 8)
            region_count += 1
            imagelist.append(fill)
            if region_count % 100 == 0:
                plt.imshow(imagelist[region_count])
                plt.title("Flood Fill by region")
                plt.show()
```

</details>
