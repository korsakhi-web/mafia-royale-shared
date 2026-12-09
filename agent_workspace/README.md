# Mafia Royale Agent Workspace

This directory is the shared coordination space for the five coding tools working on Mafia Royale.

## Directory structure

- `RULES/`: Mandatory workflow, security, and collaboration rules.
- `TASKS/`: Approved task briefs assigned to individual agents.
- `REPORTS/`: Execution reports, test evidence, and completion status.
- `REVIEWS/`: Independent code reviews and review decisions.

## Agent responsibilities

| Tool | Primary responsibility |
|---|---|
| ChatGPT | Project coordination, architecture, task approval, and integration decisions |
| OpenCode | Larger engineering changes |
| Kilo Code | Flutter and UI work |
| Cline | Focused features and bug fixes |
| Goose | Independent tests, contracts, and documentation |
| Aider | Git, diff review, and small fixes |

## Important

GitHub is the shared source of approved project files. Each agent must use an authorized checkout or isolated worktree. A shared repository does not automatically connect or authorize an agent.

Read `RULES/AGENT_WORKFLOW.md` before starting any task.
