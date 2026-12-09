# Mafia Royale Shared Project Repository

This repository is the curated shared source for the Mafia Royale project and its authorized coding agents.

It is not a full mirror of the developer's computer. Only approved project files, documentation, tests, and sanitized configuration templates belong here.

## Repository structure

| Directory | Purpose |
|---|---|
| `.github/workflows/` | GitHub Actions workflows |
| `flutter/` | Flutter application, assets, and tests |
| `nakama/` | Nakama server modules, configuration, and tests |
| `supabase/` | Supabase functions, migrations, and configuration templates |
| `shared/` | Shared architecture, implementation, audit, and deployment documentation |
| `agent_workspace/` | Agent task briefs, reports, reviews, and workflow rules |

## Coding agents

| Tool | Responsibility |
|---|---|
| ChatGPT | Coordination, architecture, task definition, and integration decisions |
| OpenCode | Larger engineering changes |
| Kilo Code | Flutter and UI implementation |
| Cline | Focused features and bug fixes |
| Goose | Independent tests, contracts, and documentation |
| Aider | Git and diff review, small fixes |

The tools are not automatically connected to this repository. Each agent must be explicitly configured and authorized to use an appropriate checkout or isolated Git worktree.

## Required reading before implementation

1. `agent_workspace/README.md`
2. `agent_workspace/RULES/AGENT_WORKFLOW.md`
3. The relevant project documentation under `shared/`
4. The approved task brief under `agent_workspace/TASKS/`

## Task lifecycle

1. A task is defined with a unique ID, one code owner, scope, and acceptance criteria.
2. The user approves the task and its boundaries.
3. The assigned agent works in its own branch and Git worktree.
4. The agent submits its diff, test evidence, and execution report.
5. An independent review checks the result when practical.
6. Integration into `main` requires explicit user approval.
7. Push, release, and deployment each require separate explicit authorization.

## Security and repository boundaries

- Never commit real credentials, tokens, private keys, or production environment files.
- Use sanitized examples and templates only.
- Never include real user data or production database backups.
- Do not modify production infrastructure or perform production deployment without explicit authorization.
- Authentication, wallet/economy, permissions, database migrations, and network contracts require dedicated review.
- Do not add backups, caches, temporary files, or unrelated local artifacts.

## Change and test evidence

Every task report must identify the task, agent, base commit, changed files, diff, commands executed, test results, limitations, and unresolved concerns.

A test must never be reported as passed unless it was actually executed and its result is available.

## Source of truth

The Git history of this repository records approved shared changes. The original local project directories remain recovery sources and must not be modified by repository preparation or agent setup.

When required project context is missing, request the specific file or decision. Do not reconstruct sensitive or unavailable project behavior from guesses.
