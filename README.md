# Starter Schedule

The schedule website for golf course starters on the Links and Harbor courses.

**Site:** https://floydaccount.github.io/Starter-Schedule/

Starters use it to see when they work and to ask for days off. The scheduler uses it to make each month's schedule, either on the page or from the Excel workbook, and to see hours and days off.

It works the same on a phone and a computer. There are three passwords:

- the **starters'** password, which opens the schedule. Starters choose their name once, and stay signed in for 60 days.
- the **schedule** password, which also opens **Edit Schedule**.
- the **upload** password, which also opens **Tools**. The page asks for it there, once. Signing in with it goes straight to Tools.

The last two work for 12 hours, or until the tab is closed. If that runs out while something isn't saved, the page asks for the password again and everything is still there.

## Making or changing a month

1. Sign in with the schedule password, choose the month at the top and open **Edit Schedule**.
2. Press a box and choose a name. On a computer you can also type: the first letters of a name, then Enter. The arrow keys move between boxes, and Ctrl+Z takes back the last change.
   - People who are free come first. Below them are those who asked for the day off or already work that day, and in gray those with no shifts in the last 30 days.
   - **Other hours** is for a shift at an unusual time, and **Add someone new** is for a name that isn't in the list yet.
   - Course notes are typed at the end of the row. On a phone, press **Note** under the day.
3. Press **Save**. Nobody sees a change before that. **See changes** lists what isn't saved yet, and **Discard changes** drops it.

After a save, **Undo** brings back the month from before.

## Uploading a month from Excel

You need the Excel workbook you already keep, with one tab per month. There is nothing to convert.

1. Open **Tools**. It asks for the upload password the first time.
2. Under **Upload a month**, choose the workbook. It opens on the newest month in the file.
3. Look over the month. Anything with a dashed line around it is different from the website. Press a date in the list to go to that day.
   - **Who is ...?** appears for a name the website doesn't know. Choose the starter, or say it's someone new. The website remembers your answer.
   - **Fix in Excel first** lists mistakes that have to be fixed in the workbook. Save it, then choose it again.
   - **Please check** lists anything the website had to fill in, such as a missing shift time.
4. Press **Publish**. If something is wrong, **Undo** brings back the version from before. It warns you if the month was changed after the upload, because those changes go too.

### How the workbook is read

- The month and year come from the title at the top of the tab, such as `January 2027 SCHEDULE`. The year in the date cells is ignored.
- Each course cell lists people and shifts separated by commas: `Pat S 7-3, Lee M 9-6`.
- A shift that starts at 7:00 is the Early shift. Anything later is the Late shift.
- A course note goes on the course it names. If it doesn't name one, the color of its cell decides: green for Links, blue for Harbor. With neither, it goes on both. Starting a note with `H-`, `L-` or `H/L-` also sets the course.
- Nicknames and common misspellings are kept in the Google Sheet's **Starters** tab, where they can be edited.

## Cleaning up names

Use this when someone is in the schedule under two names.

1. Open **Tools**, then **Clean up names**.
2. For each pair under **Likely the same person**, choose whether they are. Leave any you aren't sure of. **All names** is for correcting any other spelling.
3. Press **See what will change**, then **Save**. Every month changes, and the next Excel upload uses the new names too.

**Undo it** puts back the last change. **Things to check** lists possible mistakes in the schedule, such as someone on both courses on one day.

## Days off

Starters press the days they can't work in **Days Off**, then **Save**. The scheduler sees everyone's days there and can also mark them for somebody. In **Edit Schedule**, they are beside each day.

## Printing and downloading

**Print** prints the screen you are on. On **Schedule** that is a calendar for the wall, and on **Edit Schedule** a list with a row for each day.

**Download** makes an Excel file of it. A downloaded month is laid out like the workbook, so it can be changed in Excel and uploaded again.

On a phone, both are at the bottom of the page.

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
| `css/`, `js/` | Styles and code. `js/main.js` starts everything, each `js/view-….js` draws a screen, and `js/config.js` holds the Apps Script address |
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
node --test apps-script/dev/rules.test.js apps-script/dev/names.test.js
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

**One-time setup:** `clasp` needs a `.clasp.json` file containing the script's id, which is not in this repo. The script also needs these Script Properties, set under Project Settings in the Apps Script editor:

| Property | Value |
|---|---|
| `SHEET_ID` | The id of the Google Sheet, from its web address |
| `STARTER_PASSWORD` | The starters' password |
| `SCHEDULER_PASSWORD` | The schedule password |
| `ADMIN_PASSWORD` | The upload password |
| `REQUIRE_SIGN_IN` | `yes` once the page sends a key with every request. Without it, anyone who knows the script's address can read and change the schedule |

The passwords are only kept there. The page sends what someone types to the script once and gets a key back, and the browser keeps the key, never the password. To change a password, change its property. Anyone who signed in with the old one then has to sign in again.

## Keep out of this repo

It is public. Never commit the real workbooks, exports from the Sheet, any of the passwords, the Sheet's id or `.clasp.json`. Use invented names in tests.
