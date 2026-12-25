---
title: Floodfill algorithm
date: 2018-08-10
updated: 2026-12-25
tags:
  - algorithms
  - dataviz
---

Flood Fill is a way to visit every point in a bounded region. This makes it useful for many purposes. In this post I implement the "bucket fill" flood fill algo.

<FloodFillDemo />

:::ai
Updated December 2026 from the original 2018 Python/NumPy notebook (which ran recursive `flood_fill(x, y, old, new)` on a `128×128` array and saved Matplotlib snapshots every 100 regions). The browser canvas above uses an iterative queue/stack traversal (switchable between **BFS** wave and **DFS** depth-first, 4-way or 8-way) so large contiguous regions near the ~59% site-percolation threshold never overflow the call stack.
:::
