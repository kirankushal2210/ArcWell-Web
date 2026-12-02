# Phase 24: Spreadsheet import and sheet view

> Agreed 2026-12-02 after studying Tonnage. Frontend only, with no new libraries. Depends on phase 21.
> **Status (2026-12-02):** built and checked in a browser on the production build; see [`docs/status.md`](../status.md).

**Delivers:** bring an existing Excel, CSV or Google Sheets program in, and edit a week like a sheet.

## 1. Why

Arcwell's coaches live in Excel and Google Sheets. Retyping a 12-week program is the biggest
reason not to switch. If the program comes over in a minute, the switch is easy.

## 2. What

### Import a program

The dialog is opened from the builder, and from the start options of an empty plan.

1. **Bring the sheet in:** upload `.xlsx` or `.csv`, or paste cells copied from Excel or Google
   Sheets. `.xlsx` is read in the browser with its built-in unzip
   (`DecompressionStream("deflate-raw")`), so no library is needed. Only the first sheet is
   read, and this is stated.
2. **Match the columns:**
   - The columns are guessed from the header row: Week, Day, Exercise, Sets, Reps, Load, RPE,
     Rest, Notes.
   - The coach can change each one, and "Not used" ignores a column.
   - Week and Day may be blank and carry down from the row above, which is how most sheets are
     laid out.
3. **Check the exercises:**
   - Every exercise name is shown as one of:
     - "In your library" (an exact or case-insensitive match)
     - "Close to …", with a one-click swap, e.g. "Bench Press (Barbell)" → "Bench press"
     - "New", kept as typed
   - Rows that can't be read are listed with the row number and the reason. They are skipped,
     never guessed.
4. **Bring it in:** replace the block, or add the weeks after the existing ones. This lands as a
   draft, and the coach saves it as usual.

### Sheet view

- A "Columns / Sheet" switch in the builder. Sheet shows the open week as one table: Day, #,
  Exercise, Part, Sets, Reps, Load, RPE, Rest.
- Cells can be edited. Arrow keys move between cells, Enter edits or commits, and Esc cancels.
- Pasting a block of cells fills from the selected cell down and across.

### Export

"Download as CSV" saves the whole block in the same column layout, so a sheet can go out and
come back.

## 3. Done when

- [x] Pasting cells copied from a sheet, a CSV and a real .xlsx each import correctly.
- [x] Column guesses work, and can be changed; blank Week and Day carry down.
- [x] Exact, close and new exercise matches show, and the swap works.
- [x] Bad rows are listed by row number and skipped.
- [x] Replace and add-after both work, land as a draft, and show in What changed.
- [x] The sheet view edits cells, moves with the keyboard and takes a pasted range.
- [x] Download as CSV and importing it back gives the same block.
- [x] Unit checks for the parsers pass; tsc, build and the browser test pass.
