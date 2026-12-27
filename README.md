# TTB+

A UofT timetable planner: pick your year and program, see your required courses, and build a timetable without conflicts.

```bash
npm install
npm run dev
```

## Data

Everything is static JSON in `public/data`, so there is no backend.

- `npm run sync:courses` pulls all eight faculties from the public Timetable Builder API, plus the term dates from the Engineering calendar (which lists the Arts & Science ones too). Seat counts are only as fresh as the last sync.
- `npm run sync:programs` reads every Arts & Science program from the Academic Calendar and turns the text into requirements (`scripts/parse-requirements.mjs`).
- `npm run sync` does both.

### Daily updates

`.github/workflows/update-courses.yml` runs both scripts every morning on GitHub and commits whatever changed. If your host redeploys on push, the site updates itself. To run it by hand: Actions tab, "Update courses", "Run workflow".

- A script saves only if its results look complete. Otherwise the last good data stays and the run is marked failed.
- When UofT posts the next Fall-Winter session, the app switches to it once most courses are up.
- Until UofT posts next year's term dates, they are estimated from the usual pattern. The official ones replace them automatically.

## Code

- `src/lib/schedule.ts`: conflict checks, the section solver, and Rearrange
- `src/lib/store.ts`: saved state (localStorage) and share links
- `src/components/Planner.tsx`: requirements and electives
- `src/lib/changes.ts`: notices when a saved course, section or time changed
- `src/components/Grid.tsx`: the timetable
- `src/styles.css`: design tokens from `DESIGN.md` at the top

`npm test` runs the scheduler and parser tests. `npm run build` outputs to `dist/`.
