---
name: create-pr
description: Create or update GitHub pull requests using the gh CLI with very concise titles and bodies. Use when asked to open a PR or revise its description.
---

# Create a PR

- Always use the GitHub CLI (`gh`) for PR operations. Do not use connectors,
  browser automation, or direct API calls. If CLI authentication is unavailable,
  report the blocker instead of switching tools.
- Check the current branch, working tree, and diff against the intended base.
  Include only the requested changes; reuse an existing PR for the branch.
- Push the intended branch when authorized, then use `gh pr create` or
  `gh pr edit` with an explicit repository and PR/branch. Specify the base and
  head when creating a PR.
- Use a short title that states the change. Keep the body to **two short
  sentences or bullets, ideally under 50 words**: what changed and why, then
  actual validation. Mention a material limitation briefly when needed.
  Follow a required repository template with minimal wording.
- Omit work logs, conversation history, exhaustive file lists, and boilerplate.
  Never claim checks passed unless they did.
- Write the body to a temporary file and pass `--body-file` to preserve literal
  text and avoid shell interpolation.
- Return the PR link with a brief status. Creating a PR does not authorize
  merging or deployment.

Example body:

```text
Build compiled assets before deploying to GitHub Pages to fix the blank page.
Verified the production build and loading under /classfinder/.
```
