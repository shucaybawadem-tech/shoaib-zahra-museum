# The Museum of Us

A 3D gallery where Shoaib gets down on one knee and asks Zahra a question.
Built with Three.js, three-vrm, GSAP and Vite. No backend and no database.

## Run it

```powershell
npm.cmd install
npm.cmd run dev        # development, opens on http://localhost:5173
npm.cmd run build      # production build, written to dist
npm.cmd run preview    # look at the production build
```

## Change things

| I want to change | Where |
| --- | --- |
| The question, the NO messages, the final words | `src/config.js` |
| Picture titles, heights, hair, skin and clothing colours | `src/config.js` |
| The pictures on the walls | replace `public/assets/images/art-1.jpg` to `art-8.jpg` |
| The music | replace `public/assets/audio/museum-theme.mp3` |

`art-1.jpg` is the big one on the dark wall. Photos of any shape work: the frame resizes itself.

## Put changes online

```powershell
git add .
git commit -m "Update the museum"
git push
```

Once the GitHub repository is connected to Netlify, each push goes live by itself in a minute or two.
To publish by hand: `npm.cmd run build`, then `netlify.cmd deploy --prod --dir=dist --no-build`.

## Files

| File | What it does |
| --- | --- |
| `src/main.js` | Starts everything: loading, clicks and taps, mode switch, frame loop |
| `src/config.js` | Words, pictures and colours |
| `src/museum.js` | Walls, polished floor, lighting, frames, bench, sculpture, wall display |
| `src/characters.js` | Shoaib and Zahra: body movement, faces, the ring box |
| `src/proposal.js` | What the wall display shows, the cat, YES and NO |
| `src/animations.js` | The proposal sequence, the celebration, the hearts |
| `src/camera.js` | Cinematic and Explore cameras |
| `src/audio.js` | Background piano |

## Credits

- Characters are adapted from VRoid Studio sample models by pixiv (Sakurada Fumiriya, Sendagaya Shino,
  HairSample_Female), released under CC0. Clothing, colours and proportions were changed.
- Paintings, music and the cat were made for this project.
- Fonts: Instrument Serif and Figtree (SIL Open Font License).
- Libraries: Three.js and @pixiv/three-vrm (MIT), GSAP (standard no-charge licence), Vite (MIT).
