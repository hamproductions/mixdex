# MIXDEX

A trainer for the MIXes and 口上 that people call at Japanese idol concerts. Look one up in Japanese or in letters, hear it on the beat, repeat one line until it sits, then practise from memory.

**https://hamproductions.github.io/mixdex/**

- 186 MIXes, 149 of them with a rhythm and a voice at 50, 75 and 100 %. A rhythm comes from a recording or from a page that writes the MIX line by line, never from a guess.
- Works without a connection after the first visit. What you have learned stays in your browser.
- Japanese and English, light and dark. Every screen and setting has its own link.

## Work on it

```sh
npm ci
npm run dev
npm run typecheck && npm test && npm run build
```

A push to `main` is checked and published by GitHub Actions. The build goes to `dist/` and is not committed.

| Folder | What |
|---|---|
| `src/` | The app: React, TypeScript, Vite, Tailwind |
| `src/data/` | The MIXes, and `rhythm.json` with every hit |
| `public/voices/` | The calls. After new files raise `VOICE_VERSION` in `src/data/rhythm.ts` |
| `research/` | How the rhythms were measured, the recordings, and the scripts. Start with `research/rhythms.md` |
| `docs/` | `moving-an-app.md`: how this app moved here from vibe-code-creations |

`npm run build:personal` makes the signed-in copy for the owner's own server, in `dist-personal/`.

## Credits

Voice: VOICEVOX:ずんだもん. The licences of the libraries and fonts are in [licenses.txt](public/licenses.txt). MIXDEX itself has no licence.
