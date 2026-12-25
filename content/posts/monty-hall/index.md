---
title: Monty Hall
summary: Monty Hall brain teaser
date: 2019-07-05
updated: 2026-12-25
tags:
  - algorithms
  - statistics
  - python
---

The famous [Monty Hall brain teaser](https://en.wikipedia.org/wiki/Monty_Hall_problem):

> Suppose you're on a game show, and you're given the choice of three doors: Behind one door is a car; behind the others, goats. You pick a door, say No. 1, and the host, who knows what's behind the doors, opens another door, say No. 3, which has a goat. He then says to you, "Do you want to pick door No. 2?" Is it to your advantage to switch your choice?

There is a really [fun discussion over at Marilyn vos Savant's site](http://marilynvossavant.com/game-show-problem/).

<MontyHallDemo />

Not switching doors wins a third of the time, which makes intuitive sense, since we are choosing one door out of three. Switching our guess increases the win rate to two thirds — so our chances of winning essentially double if we switch our guess once a goat door has been opened.

This is a good [monty hall infographic](https://somethingaweek.wordpress.com/2010/08/19/22-lets-make-a-deal/).

## What if Monty never reveals a goat?

What if Monty never opens a goat door, and just gives us a chance to switch the guessed door? Toggle **No reveal** above: there is no impact of switching our guess if a goat door hasn't been revealed. Which makes sense too, since whatever door we choose, it has 1/3 probability of winning.

:::ai
Updated December 2026 from the original 2019 Python notebook below into a live browser simulation — supporting both the classic reveal and no-reveal variants from the original post, plus a 10-door and 100-door toggle to make the probability concentration visible.
:::

<details class="appendix">
<summary>Appendix: Original 2019 Python notebook</summary>

There are many ways to do this, but to keep it simple and human comprehensible I'm going to do it one game at a time.

First up, a helper function which takes the door number guessed and the door opened up by the host to reveal a goat, and returns the switched door:

```python
import random
import numpy as np
import matplotlib.pyplot as plt


def switch_door(guess, goat_door_opened):
    """takes in the guessed door and the goat door opened
    and returns the switched door number"""
    doors = [0, 1, 2]
    doors.remove(goat_door_opened)
    doors.remove(guess)
    return doors[0]


def monty_hall(guess=0, switch_guess=False, open_goat_door=True):
    """sets up 3 doors 0-2, one which has a prize, and 2 have goats.
    takes in the door number guessed by the player and whether he/she switched door
    after one goat door is revealed"""

    doors = [door for door in range(3)]
    np.random.shuffle(doors)
    prize_door = doors.pop()

    goat_door_opened = doors[0]

    if goat_door_opened == guess:
        goat_door_opened = doors[1]

    if switch_guess:
        return switch_door(guess, goat_door_opened) == prize_door
    else:
        return guess == prize_door


no_switch = np.mean([monty_hall(random.randint(0, 2), False) for _ in range(100000)])
# -> 0.33196

yes_switch = np.mean([monty_hall(random.randint(0, 2), True) for _ in range(100000)])
# -> 0.66534
```

And the no-reveal variant, removing the host revealing a goat door:

```python
def switch_door_no_revel(guess):
    """takes in the guessed door
    and returns the switched door number"""
    doors = [0, 1, 2]
    doors.remove(guess)
    np.random.shuffle(doors)
    return doors[0]


def monty_hall_no_reveal(guess=0, switch_guess=False):
    """sets up 3 doors 0-2, one which has a prize, and 2 have goats.
    takes in the door number guessed by the player and whether he/she switched door
    """

    doors = [door for door in range(3)]
    np.random.shuffle(doors)
    prize_door = doors.pop()

    if switch_guess:
        return switch_door_no_revel(guess) == prize_door
    else:
        return guess == prize_door


no_switch_no_reveal = np.mean([monty_hall_no_reveal(random.randint(0, 2), False) for _ in range(100000)])
yes_switch_no_reveal = np.mean([monty_hall_no_reveal(random.randint(0, 2), True) for _ in range(100000)])
```

</details>
