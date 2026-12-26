# How it works

```
a song ──► score.ts ──► a Score: notes, hits, scenes, bars, each at a time in seconds
                            │
             a time ──► Frame ──► a look's paint() ──► a list of shapes ──► stage.ts ──► a picture
```

- **`src/song/score.ts`** turns a project into a `Score`. It follows Discobot's own export, and
  `test/score.test.ts` holds it to that: for every sample song it runs Discobot's export with the synth
  listening instead of sounding, and compares each note. If the submodule is moved on and a timing rule
  has changed, that test fails.
- **`src/looks/`** has one file for each look. A look is a function from a moment to shapes. It must depend
  on nothing else: no clock, no memory of the last frame, no `Math.random` (use `chance`). That is what lets
  you jump about in a song, and what makes a video the same as what was watched. `test/looks.test.ts`
  checks it for every look and every song.
- **`src/draw/stage.ts`** is the only file that touches WebGL.
- **`src/video.ts`** draws each frame of a video in turn and encodes it. It is not a screen recording.
- **`src/song/sources.ts`** is every way a song gets in. Reading this browser's Discobot projects works
  because both pages are on one site; that store is only ever read.

## Writing a look

Copy the shortest one (`cutouts.ts`), give it an `id`, and add it to `src/looks/index.ts`. The middle of
the picture is `0,0`, y goes up, and the shorter side is 2 long, so a look works at any shape if it asks
`frame.view` how far the edges are. `frame.sounding()` is what is heard now, `frame.pulse('kick')` how
strongly the kick is still felt, and `frame.lane(note.lane)` that synth's colour. A branch with `look` in its
name has pictures of every look taken on GitHub, in the run's `results` artifact.

## Moving Discobot on

```bash
git -C vendor/discobot fetch && git -C vendor/discobot checkout origin/main
npm test
```
