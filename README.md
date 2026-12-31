# Starter Schedule

The schedule website for golf course starters on the Links and Harbor courses.

**Site:** https://floydaccount.github.io/Starter-Schedule/

Starters use it to see who is working and to request days off. The scheduler uses it to upload each month's schedule, assign shifts, and see hours and requests.

## Uploading a new month

You need the Excel workbook you already keep, with one tab per month. There is nothing to convert.

1. Sign in with the schedule password and open the **Scheduler** tab.
2. Press **Upload Schedule**, type the upload password and choose the workbook.
3. Look over the preview. It opens on the newest month in the file.
   - **Who is ...?** appears for a name the site has not seen. Pick the starter, or say they are new. The site remembers your answer.
   - **Problems** must be fixed in the workbook before you can publish. Then choose the file again.
   - **What will change** compares the file with what is on the site now.
   - **Please check** lists anything the site had to fill in, such as a missing shift time.
4. Press **Publish**. If something is wrong, press **Undo** to bring back the version from before.

### How the workbook is read

- The month and year come from the title at the top of the tab, such as `January 2027 SCHEDULE`. The year in the date cells is ignored.
- Each course cell lists people and shifts separated by commas: `Pat S 7-3, Lee M 9-6`.
- A shift that starts at 7:00 is the Early shift. Anything later is the Late shift.
- A course note goes on the course it names. If it doesn't name one, the color of its cell decides: green for Links, blue for Harbor. With neither, it goes on both. Starting a note with `H-`, `L-` or `H/L-` also sets the course.
- Nicknames and common misspellings are kept in the Google Sheet's **Starters** tab, where they can be edited.

## Cleaning up names

Use this when the same person is in the schedule under two spellings.

1. In the **Scheduler** tab, press **Clean Up Names** and type the upload password.
2. For each pair the site suggests, say whether they are the same person or different people. Skip any you aren't sure of. **All names** is for correcting any other spelling.
3. Press **See What Will Change**, then **Save**. Every month changes, and the next Excel upload uses the new names too.

**Undo** puts back the last change. **Things to check** lists possible mistakes in the schedule, such as someone on both courses on one day.

## How it works

```mermaid
flowchart LR
  W[Excel workbook] --> P[Website on GitHub Pages]
  P <--> S[Google Apps Script]
  S <--> G[(Google Sheet)]
```

- **The website** is plain HTML, CSS and JavaScript modules. There is no build step: GitHub Pages serves the files exactly as they are in `main`.
- **Apps Script** reads the workbook, checks it, and is the only thing that writes to the Sheet.
- **The Google Sheet** holds the schedule, course notes, day-off requests, starter names, upload backups and the last name change.

| Folder or file | What it is |
|---|---|
| `index.html` | The page layout |
| `css/`, `js/` | Styles and code. `js/main.js` starts everything; `js/config.js` holds the Apps Script address |
| `tests/` | Quick checks on the website's files |
| `apps-script/` | The Google Apps Script code |
| `apps-script/dev/` | Tests for the script, and how to run them on a separate Google test project |

## Working on it

Modules don't load from a double-clicked file, so serve the folder and open http://localhost:8000:

```
py -m http.server 8000
```

> **A page on your own computer still uses the real schedule.** Looking around is safe. Saving, publishing and submitting requests are not.

Run the checks with [Node.js](https://nodejs.org) 22 or newer:

```
node --test tests/
node --test apps-script/dev/rules.test.js
```

Saving and undo are tested on Google itself, using a separate test project. See [`apps-script/dev/README.md`](apps-script/dev/README.md).

## Putting changes live

If both parts changed, update Apps Script first, so the page never asks for something the script can't do yet.

**Website:** anything merged to `main` goes live in about a minute. After changing a file in `css/` or `js/`, run `node --test tests/`. It gives you the new version to put in `index.html`, so browsers don't mix old and new files.

**Apps Script:** GitHub doesn't update it. Use [clasp](https://github.com/google/clasp), signed in to the Google account that owns the script, from the `apps-script/` folder:

```
clasp push
clasp update-deployment <deployment id>
```

Always update the existing deployment. A new one gets a new address, and the website would keep using the old one. The deployment id is the part of the address in `js/config.js` between `/s/` and `/exec`.

**One-time setup:** `clasp` needs a `.clasp.json` file containing the script's id, which is not in this repo. The script also needs two Script Properties, set under Project Settings in the Apps Script editor:

| Property | Value |
|---|---|
| `SHEET_ID` | The id of the Google Sheet, from its web address |
| `ADMIN_PASSWORD` | The upload password |

## Keep out of this repo

It is public. Never commit the real workbooks, exports from the Sheet, the upload password, the Sheet's id or `.clasp.json`. Use invented names in tests.
