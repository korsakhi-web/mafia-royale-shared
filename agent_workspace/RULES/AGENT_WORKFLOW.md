# Mafia Royale Agent Workflow Rules

## 1. Task authorization

- No agent may start implementation without an approved task brief.
- Every task must have a unique task ID, one code owner, and a defined scope.
- The task brief must identify the goal, relevant context, allowed files, expected behavior, acceptance criteria, and required tests.
- If required files or decisions are missing, the agent must ask instead of guessing or expanding scope.

## 2. Agent ownership and isolation

- Assign one code-owner agent to each task.
- Use a separate Git worktree and branch for each agent's implementation.
- Do not let agents edit the same working tree concurrently.
- Independent review should be performed by a different agent when practical.
- Never modify `main` directly during task implementation.

## 3. Mandatory security boundaries

Agents must not access, copy, expose, or modify:
- Production credentials, real environment secrets, private keys, or tokens.
- Real user data or production database backups.
- Production infrastructure or deployment settings without explicit authorization.

Only sanitized templates and approved test data may be used.

Changes involving authentication, wallet/economy, permissions, migrations, or network contracts require dedicated review.

## 4. Implementation boundaries

- Modify only files explicitly allowed by the task brief.
- Do not perform unrelated refactoring or dependency changes.
- Do not install tools, download packages, restart services, or change containers without authorization.
- Do not run production builds, production deployments, or destructive cleanup operations.
- Preserve the original source and recovery copies.

## 5. Evidence and reporting

Every agent must submit a report containing:
- Task ID and agent name.
- Source branch and base commit.
- Result branch and resulting commit, if created.
- Exact changed file list and diff summary.
- Commands and tests actually executed.
- Test results, failures, and limitations.
- Security or scope concerns.
- Any unresolved questions.

Never claim a test passed unless it was actually executed and its result is available.

## 6. Review and integration gates

1. ChatGPT/user approves the task brief and scope.
2. The assigned agent implements in its isolated worktree.
3. The agent submits its diff and evidence report.
4. A separate review checks scope, correctness, security, and tests.
5. Changes move to an integration/review branch only after review approval.
6. Changes enter `main` only after the user's explicit approval.
7. Push, release, and deployment each require explicit authorization.

A failed test or rejected review stops the integration process. Do not automatically roll back shared history or databases.

## 7. Approval rule

An agent's completion report is not permission to merge, push, release, deploy, or alter another environment. Those actions require separate explicit approval from the user.
