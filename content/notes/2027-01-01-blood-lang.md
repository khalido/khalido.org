---
date: 2027-01-01
kind: link
link: https://blood-lang.org/
tags:
  - ai
  - dev
  - agentic
draft: true
---

TODO: write this — your take on [Blood](https://blood-lang.org/) ([GitHub](https://github.com/anomalyco/blood), [Flavio Copes deep dive](https://flaviocopes.com/blood/)).

<!-- Candidate quotes (pick & trim): -->

> Most new languages pick one of those ideas and spend 5 years getting a hello world to compile. Blood showed up on day one with a self-hosting compiler, a 3.6 million line repository, and working CLI tools like `bgrep`, `bfd`, `bjq`.
> — [Flavio Copes](https://flaviocopes.com/blood/)

> This combination also happens to fit how coding agents work. An agent can write fast, messy code in seconds, so the bottleneck shifts from typing syntax to verifying that the code actually obeys your rules.
> — [Flavio Copes](https://flaviocopes.com/blood/)

> I’m making a programming language called blood.
>
> Faster than rust, a powerful type system, all the power of effect systems, metaprogramming, zero-cost worktrees, semantic merging, sqlite-stored content-addressable code.
>
> Psychosis? Hopefully not.
> — [@kitlangton](https://x.com/kitlangton/status/2119137520529375499)

> slop is a natural by-product of prompting. one must account for it, just as the carpenter accounts for sawdust, the butcher for offal, the smelter for slag.
> — [@kitlangton](https://x.com/kitlangton/status/2136213323125506529)

:::ai
[Blood](https://blood-lang.org/) ([`anomalyco/blood`](https://github.com/anomalyco/blood), MIT license, 32.9k GitHub stars as of January 1, 2027) is an open-source systems language from Anomaly (the team behind OpenCode), teased by Kit Langton on November 7, 2026 and released December 22, 2026. It targets native binaries and WebAssembly with compile-time ownership (no GC or Rust-style `'a` lifetime annotations), typed side effects, built-in property testing and finite model checking, ~0.2s incremental checks across its 3.6M-line repo, and a bundled `skills/blood/SKILL.md` for coding agents. Its homepage publishes self-reported speedups over `ripgrep` (2.37×), `simdjson` (1.42×), `libdeflate` (1.38×), and `libjpeg-turbo` (1.23×), while warning that the language is early pre-alpha with no backward compatibility before 1.0 and unaudited crypto/TLS. *(Verified January 1, 2027.)*
:::
