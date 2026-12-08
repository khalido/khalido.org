---
title: "fx on my issues: a small agent action after trying the big ones"
date: 2026-09-11
summary: I wanted an agent that reads the repo and leaves a note on every issue. The big agents were heavy, pi needed extensions, so I built the plumbing around fx instead.
draft: true
tags:
  - ai
  - github
---
<!-- Draft from KO's notes, by Claude, 2026-09-11. Rewrite in your own words before publishing; the repo's writing policy says the human writes the prose. TODOs mark things I did not know. -->

I wanted one thing: open an issue, and something that has read the code leaves a short note under it. Where this lives, what already covers it, which issue it duplicates, what to check first. Then `/fx why is the sync running twice?` when I have a question, and `/fx pr` when I want a draft to look at. No app to install, no service in the middle, one comment that gets edited rather than a new one every run.

## What I tried first

The big coding agents have GitHub actions. [claude-code-action](https://github.com/anthropics/claude-code-action) is the one to copy security from, and I did: the write-access check, the human-actor check, the list of hidden markup to strip out of an issue before a model sees it. But it is heavy for an issue note, and I did not want the bill of a frontier model on every edit of every issue. [opencode](https://opencode.ai/docs/github/) was the same shape, a bit heavier, a bit slower, and wants to be an app.

[shaftoe/pi-coding-agent-action](https://github.com/shaftoe/pi-coding-agent-action) was the closest. It is where I got the comment marker and the 👀 reaction. But pi wants extensions for the basics, and every extension I picked up did a billion things when I wanted one. I asked for a web fetch and got a plugin with opinions about everything. TODO: one concrete example of the extension that tipped you over.

So I started building my own agent. TODO: a line on how far you got before you stopped.

## Then fx

[fx](https://fx.sh) is Vercel Labs' coding agent, and it was a breath of fresh air. It just does the things: reads `AGENTS.md`, discovers skills, speaks MCP, searches and fetches the web, and saves a session you can read afterwards with every tool call in it. One binary, weekly releases, JSON out of every command. On the AI Gateway the web search is provider-native: I wrote "last six months, news.ycombinator.com" in a prompt and the recorded call had a date window and a domain filter on it. Nothing to install for that, and you are not tied to one search provider. TODO: check that last claim against fx's web search page before publishing.

What I built is the GitHub plumbing around it, and it is a composite action, all shell, no `dist/` to trust: [khalido/fx-agent-action](https://github.com/khalido/fx-agent-action).

## What it does

- A note on every issue opened or edited by someone with write access, rewritten in place when the issue changes.
- `/fx <question>` anywhere in a comment answers, read-only, with a shell and scratch edits so it can try a fix and run the tests before it speaks. The checkout is thrown away.
- `/fx pr <what to build>` edits the tree and opens a **draft** pull request from exactly what changed. A person clicks the button.
- One comment per job, found by a hidden marker and edited. The footer says fx, model, tokens, cost in cents and seconds, and stacks the earlier runs when a comment is rewritten.
- The whole session as one HTML file on the run, kept a week. Read that before guessing.

The note prompt lives inside the action, so when I improve it, every repo using the action gets the better note on its next issue. A repo adds what it wants in its own `AGENTS.md`, or replaces the note with a file of its own.

## What it costs

TODO: your real numbers. From today's runs: a note on `deepseek/deepseek-v4.1-flash` is a few cents; the GLM flash it replaced was about half a cent but did a third of the work. The gateway key has its own monthly budget, which is the actual control; the action's `max_cost` only notices after the fact.

## Things I would tell you before you turn it on

The thread goes to the model as evidence. The workflow's `permissions:` block decides what the agent can do, not the action, and branch protection is what makes "at most a draft PR" true. A private repo on GitHub's free plan cannot have branch protection, so there you are trusting everyone with write access and the action's own guards: fx never holds a GitHub token, and a run that finds fx has edited the action's own scripts stops before it pushes. Anyone who can trigger a run can spend the key.

Setup is a workflow file, a gateway key, a secret, and one repo setting GitHub leaves off. The [README](https://github.com/khalido/fx-agent-action#readme) is the 80%; the [guide](https://github.com/khalido/fx-agent-action/blob/main/docs/guide.md) is the rest.
