# Kamiping Synced

![preview](marketplace/preview.gif)

A [Spicetify](https://spicetify.app/) extension that shows a head-shaking GIF next to your player, synced to the beat of your music.

The frame is computed from the song position and the track's beat grid on every screen refresh, so the animation stays on the beat through tempo changes, seeks and pauses.

## Install

### Spicetify Marketplace

Search for **Kamiping Synced** in the Marketplace.

### Manual

1. Download [`marketplace/kamiping.js`](marketplace/kamiping.js).
2. Copy it into the Spicetify Extensions folder:
   - Windows: `%APPDATA%\spicetify\Extensions\`
   - macOS / Linux: `~/.config/spicetify/Extensions/`
3. Run:
   ```sh
   spicetify config extensions kamiping.js
   spicetify apply
   ```

## Settings

The settings are under **Kamiping Settings**, at the bottom of the Spotify settings page.

| Setting | Description |
| --- | --- |
| Position | Next to the player (bottom) or over the library (left). |
| Beats per head-shake cycle | `2` (default) shakes left/right on every beat. `4` runs at half speed, `1` at double speed. |
| Timing offset in ms | Moves the animation earlier (positive) or later (negative). |
| BPM used when the track has no beat data | Fallback tempo if Spotify returns no audio analysis. |
| Size on the left library | Width in % (left position only). |

## Development

```sh
yarn install
yarn build-local          # builds dist/kamiping.js
yarn watch                # rebuilds into the Spicetify Extensions folder on change
```

To publish a release, copy `dist/kamiping.js` to `marketplace/kamiping.js` and commit it.

The animation frames are embedded in `src/resources/hyper.ts` as a 4×1 JPEG sprite sheet (320×180 per frame). To regenerate it from a GIF whose first 4 frames are the loop:

```sh
ffmpeg -i hyper.gif -vf "select='lt(n,4)',scale=320:180,tile=4x1" -frames:v 1 -q:v 4 sprite.jpg
```

Then base64-encode `sprite.jpg` into the `hyperSprite` data URL.

## Credits

Based on [spicetify-cat-jam-synced](https://github.com/BlafKing/spicetify-cat-jam-synced) by BlafKing (MIT). Built with [Spicetify Creator](https://github.com/spicetify/spicetify-creator).
