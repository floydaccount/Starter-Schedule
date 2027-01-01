# Starter Schedule

A schedule website for golf course starters: plain HTML, CSS and JavaScript on GitHub Pages, with Google Apps Script and a Google Sheet behind it. `README.md` explains how it works, how to run it and how to put changes live. Read it first.

The people who use it aren't technical. Keep the wording on the page plain, and always say whether something was saved.

## Never do these without a clear OK from the person you're working with

- **Push to `main`.** GitHub Pages publishes it within a minute or so.
- **Run `clasp push`, `clasp deploy` or `clasp update-deployment` on the live script.** `clasp push` alone doesn't change the site, but the next deployment includes it.
- **Write to the live script or Sheet**, including by saving, publishing or sending a request from a page on localhost. That page uses the real schedule unless its address has `?backend=` with a test address.

Reading from the live script is fine.

## This repo is public

Never commit these, or put them in a commit message:
- real workbooks, exports from the Sheet, or real co-workers' names and schedules. Tests use invented names.
- the Sheet's id, `.clasp.json`, `apps-script/dev/.test-project.json`, or any real password
- anything in `.claude/`. It holds local notes and real data. If `.claude/STATUS.md` is there, read it for the current state of the work.

People type real passwords themselves. Don't ask for one. Passwords and sign-in keys only ever go in the body of a POST, never in a web address.

## Checks

```
node --test tests/                              # the page's files, about a second
node --test apps-script/dev/rules.test.js apps-script/dev/names.test.js   # schedule and name rules, about a second
node --test apps-script/dev/google.test.js      # saving and undo on a Google test project, several minutes
```

Run only what covers your change, and only at these points, not after every small edit:
- **Before committing a finished step:** the page tests for a page change, or the rule tests for a script change.
- **When a task is finished:** the Google tests for the part of the script you changed. If one fails, fix it and rerun that one.
- **Before the script goes live:** the full Google run, once, on the final script.

Don't rerun anything that already passed on the same code.

Keep checking in proportion to the change:
- **Layout, wording and style:** the page tests, and one look at each screen that changed, on a phone and a computer. Don't compare the whole old site with the new one.
- **A check that takes more than a minute** runs once, at the end of a task, split into parts that run side by side. The Google tests are the exception, because they can't be split.
- **A big change to the page:** show a rough version that works before building or testing the rest.

- The Google tests share one test Sheet, so never run two at once or while someone is using it.
- Don't write an imitation of Google's services. Test against the Google test project, as `apps-script/dev/README.md` describes.

## The page

- There is no build step, and it should stay that way. `js/main.js` connects the controls, and each other module has one job.
- A new module goes in the import map in `index.html`.
- Before committing a change in `css/` or `js/`, run the page tests. They give the new `v=` to put everywhere in `index.html`, so browsers don't mix old and new files.
- No code inside HTML tags, such as `onclick="..."`. Only `js/config.js` names a script address.
- Names, notes and file contents come from people, so never put them on the page as HTML without escaping them.
- Green means Links and blue means Harbor.

## The script

- `Code.js` answers the page's requests, `Upload.js` previews, saves and undoes uploads, `Names.js` does the same for Clean Up Names, `Month.js` saves a month from Edit Schedule, `DaysOff.js` saves day-off requests, `SignIn.js` checks passwords and keys, `Parser.js` holds the schedule rules, and `Xlsx.js` reads the Excel file.
- A new script file also has to be listed in `apps-script/.claspignore`, or it is never uploaded.
- Everything that changes the Sheet takes the script lock, so two saves can't mix.
- Update the script before the page when a change needs both. Always update the existing deployment, because a new one gets a new address.
- After a deployment, Google can answer from the old version for a minute or more. Wait before testing it.

## Costs

It has to stay free to run: GitHub Pages, Google Sheets and Apps Script. Don't suggest a paid service or a separate database.
