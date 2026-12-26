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

## Live, beside Discobot

`src/start.ts` picks one of three pages: the site, the frame a Discobot rack holds (when the page is inside
another), or a second window (`#screen=` and 16 hex digits).

- **`src/live/guest.ts`** speaks Discobot's guest protocol (`docs/GUEST_PROTOCOL.md` there). It asks to
  listen to every lane and drum, sends no sound, and keeps its look and colours in the project as its settings.
- **`src/live/liveSong.ts`** makes a `Score` out of notes as they arrive, with `live` set because nobody
  knows how long it will be. It forgets what no look shows any longer. The looks do not know the difference.
- **`src/live/view.ts`** is the picture. The second window is opened by the frame and told everything over a
  `BroadcastChannel` named by the 16 digits, so it can go on a projector while the rack stays on the laptop.

Notes arrive a little before they are heard, with the time they will be, so the picture is on the beat.

## A whole mix, from Segue

[Segue](https://github.com/iw978599/discobot-segue) opens this page at `#mix=` and 16 hex digits, and hands over a
`Score` and an MP3 on the `BroadcastChannel` `mirrorball-mix-` and those digits: this page says `ready`, Segue
sends `mix`, this page says `taken`. `src/song/mix.ts` checks every number of it. Each song is one section.

## Softer flashes

`Show.calm` (the page's Softer Flashes, `soft=1` in the address, on at first for anyone whose device asks for
less motion) makes `frame.pulse` swell instead of jump, turns the glow down, halves the camera's moves and leaves out rings and parted colours. A look gets it for nothing as
long as it takes its flashes from `frame.pulse`.

## Writing a look

Copy the shortest one (`cutouts.ts`), give it an `id`, and add it to `src/looks/index.ts`. The middle of
the picture is `0,0`, y goes up, and the shorter side is 2 long, so a look works at any shape if it asks
`frame.view` how far the edges are. `frame.sounding()` is what is heard now, `frame.pulse('kick')` how
strongly the kick is still felt, and `frame.lane(note.lane)` that synth's colour. A branch with `look` in its
name has pictures of every look taken on GitHub, in the run's `results` artifact.

## Keeping it from getting samey

A song is divided into chapters (`chaptersOf`: each scene, and every eight bars of a long one; live, every eight bars).

- A look says how many `modes` it has. `f.kinds(modes)` says which one this chapter is and which it is changing from:
  `is(kind)` is how much of a kind there is now, in `paint` and in the ground alike, so one runs into the next. Every
  kind comes round once before any comes again, in an order of the song's own.
- `f.energy` is how busy the music is, measured against the rest of the song, and `f.build` rises just before a new chapter.
- `camera` says where the look is seen from. `moves(f)` in `src/draw/lens.ts` is a slow move, a new one each chapter.
  Shapes are drawn through it, so going close stays sharp, and it is never let see past the picture's edge.
- `lens` is what is done to the finished picture: folds, swirl, melting, echoes, parted colours, a ring going out.
  An echo is the same picture larger, never an older one, so any moment can still be drawn by itself.

Take whatever is picked by chapter from `since(kind)`, not `f.chapter`, or it jumps while its kind is still fading.

## Moving Discobot on

```bash
git -C vendor/discobot fetch && git -C vendor/discobot checkout origin/main
npm test
```
