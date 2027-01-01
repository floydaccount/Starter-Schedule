# Testing the schedule backend

Nothing in this folder is ever uploaded to the live script: `.claspignore` allows only the live files by name.

## Three sets of tests

| Command | What it covers |
|---|---|
| `node --test apps-script/dev/rules.test.js` | Reading the workbook, the schedule rules, the list of changes, the checks on a month or days off to save, and who may ask for what. Runs in Node in under a second. |
| `node --test apps-script/dev/names.test.js` | Clean Up Names: suggestions, things to check, and what a change does to each row. Runs in Node in under a second. |
| `node --test apps-script/dev/google.test.js` | Saving from uploads, Clean Up Names, Edit Schedule and Request Days Off, undo, backups, passwords, signing in, locks, and the old actions compared with the live script. Runs on real Google Apps Script with a real Sheet, and takes several minutes. |

There is no imitation of Google's services here. Behaviour we would have guessed wrong, such as what
`Utilities.unzip` does with a damaged file, is tested against Google itself. One rule came from that: never write a
date object back to the Sheet. When the Sheet and the script are in different time zones it moves by hours, which can
turn a year stored as a date into the next year. `readTable` therefore never returns one.

Tests that use the real workbooks skip themselves when `.claude/fixtures` is not on the computer.

## The Google test project

It is a separate script called "TEST Starter Schedule upload (safe to delete)", attached to its own blank Sheet.
It may only open that Sheet, so it cannot reach the real schedule.

- `node apps-script/dev/google.js push` copies the current backend there and waits until Google serves it.
- `node apps-script/dev/google.js reset` fills the test Sheet with the real months, for trying the web page.
  Add a month to leave it out: `reset January 2027`.
- `node apps-script/dev/google.js sign-in` sets the two test passwords for signing in and turns on `REQUIRE_SIGN_IN`.
  `sign-in off` keeps the passwords but lets requests through without a key. A reset removes both.
- `node apps-script/dev/google.js time` times the answers the page asks for, from outside and inside the script.
  Google's own delays vary by a second or more, so compare the times inside the script, or ask old and new code in turns.
- `node apps-script/dev/google.js url` prints its address.

The tests replace what is in the test Sheet, so don't run them while someone is trying the page against it.

The test passwords are in `config.json`: `testPassword` for uploads and Tools, and one each for starters and the scheduler.
They are not the real ones.
The project's IDs are in `.test-project.json`, which Git ignores.

### Setting it up again

1. `clasp create-script --type sheets --title "TEST Starter Schedule upload (safe to delete)"` in an empty folder outside the repo, then `clasp create-deployment`.
2. Put `{"scriptId": "...", "deploymentId": "..."}` in `dev/.test-project.json` and run `google.js push`.
3. Open the script, run `allowThisTestSheet` once, and allow it.
