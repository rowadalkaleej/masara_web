# masara_web

The docs, glossaries and issues of this app live in the sibling repository `../masara_docs` (GitHub:
`rowadalkaleej/masara_docs`).

- **Starting a ticket or a fix, or merging:** "Starting work" and "Merging" in `../masara_docs/docs/agents/issue-tracker.md`.
- **Changing a module:** read `../masara_docs/web/modules/<module>.md`, its API counterpart
  `../masara_docs/api/modules/<module>.md`, and the glossary that `../masara_docs/GLOSSARY-MAP.md` names for it. Names
  in code and texts use the glossary's words.
- **Adding a screen, component, API call or text:** `../masara_docs/web/README.md` has the rules on one page and says
  which doc covers what.
- **A change in behaviour** also updates the module's doc, on a branch of `masara_docs`.
- **Reviewing:** `CODING_STANDARDS.md`.

## Agent skills

- Issue tracker: `../masara_docs/docs/agents/issue-tracker.md`. Pass `--repo rowadalkaleej/masara_docs` to `gh issue`, and
  write issue references in commits and pull requests as `rowadalkaleej/masara_docs#<n>`.
- Domain docs: `../masara_docs/docs/agents/domain.md`.
