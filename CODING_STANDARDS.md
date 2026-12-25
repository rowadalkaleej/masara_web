# Coding standards

For reviewing a change. The rules live in `../masara_docs/web/`; CI already checks formatting, module boundaries,
translation keys, types, tests and the build.

Every change:

- `README.md`, "The rules, on one page"
- `../masara_docs/reviewing.md`, "Claims"
- `modules/<module>.md` of each module it touches: the doc and the code must agree
- the glossary of that module, named by `../masara_docs/GLOSSARY-MAP.md`, with the words it says to avoid

When the change has:

| It has                                  | Read                                                     |
| --------------------------------------- | -------------------------------------------------------- |
| a template or styles                    | `ui-guidelines.md`, `design-rules.md`, `i18n-and-rtl.md` |
| visible texts, dates or numbers         | `i18n-and-rtl.md`                                        |
| API calls, a store or a form            | `state-and-data-access.md`, `core-services.md`           |
| a list or details page of a definition  | `definition-screens.md`                                  |
| a new file, folder or module            | `workspace-structure.md`, `module-anatomy.md`            |
| tests, or behaviour without one         | `testing.md`                                             |
| sign-in, sign-out, a session or a token | `../masara_docs/reviewing.md`                            |
