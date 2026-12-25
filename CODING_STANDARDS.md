# Coding standards

For reviewing a change. The rules live in `../masara_docs/web/`; CI already checks formatting, module boundaries,
translation keys, types, tests and the build.

Every change:

- `README.md`, "The rules, on one page"
- `modules/<module>.md` of each module it touches: the doc and the code must agree
- the glossary of that module, named by `../masara_docs/GLOSSARY-MAP.md`, with the words it says to avoid

When the change has:

| It has                                 | Read                                                     |
| -------------------------------------- | -------------------------------------------------------- |
| a template or styles                   | `ui-guidelines.md`, `design-rules.md`, `i18n-and-rtl.md` |
| visible texts, dates or numbers        | `i18n-and-rtl.md`                                        |
| API calls, a store or a form           | `state-and-data-access.md`, `core-services.md`           |
| a list or details page of a definition | `definition-screens.md`                                  |
| a new file, folder or module           | `workspace-structure.md`, `module-anatomy.md`            |
| tests, or behaviour without one        | `testing.md`                                             |

## Sign-in, sign-out, sessions and tokens

Follow the change through the code of both repositories, and ask for evidence from the real API: a test with a mocked API
cannot show what happens to the cookie or the session. Each of these has an answer:

- the access token has expired, as after a laptop wakes from sleep
- the user has lost the branch that `X-Branch-Id` names
- a second tab is open: the tabs share the refresh cookie
- somebody else signs in next on the same browser, while an answer to the first person is still on its way

## Claims

Where the issue or the pull request says that something is not affected, it also says how that was checked. Without that,
check it or report it.
