# Mirrorball

Videos for songs made in [Discobot](https://github.com/iw978599/discobot), drawn from their notes.

**Open it: https://iw978599.github.io/discobot-mirrorball/**

A visualiser usually listens to the sound and guesses. Mirrorball reads the song: every note, how long
and how hard it is, which synth plays it, each drum, and where each scene begins. So a flower opens on
the note and the lamp that lights is the synth that is playing.

- Open a share link, a published song, a project file, or a project Discobot has kept in this browser.
- Choose a look and its colours, and what is written over it.
- Every look keeps changing. Each scene of the song, and every eight bars of a long one, moves the camera and turns the
  look into something else, and it all goes faster and wilder when the music is busier.
- Softer flashes, for anyone the drums' lights are too much for.
- Make a video: wide, tall or square, up to 4K, of the whole song or one scene. It is made on your own
  device, a frame at a time, so a slow computer takes longer but skips nothing. Nothing is uploaded.

## Live, in Discobot's rack

Mirrorball can also be a guest in Discobot's rack: it listens to every lane and drum and draws them as
they are played, and opens in a window of its own for a projector or a second screen. In Discobot, choose
Add Guest and then Mirrorball.

A whole mix made in [Segue](https://github.com/iw978599/discobot-segue) can be drawn too, with Watch in
Mirrorball there.

## Working on it

```bash
git clone --recurse-submodules https://github.com/iw978599/discobot-mirrorball.git
npm ci
npm run dev          # http://localhost:3100/discobot-mirrorball/
npm run typecheck
npm test
```

Discobot itself is in `vendor/discobot`, pinned to a commit. Its own code reads the song and makes the
sound, so both are what Discobot would do. `docs/HOW_IT_WORKS.md` explains the parts and how to write a look.

GPL-3.0, as Discobot is. `CREDITS.md` lists what else is in it.
