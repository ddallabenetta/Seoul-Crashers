---
name: seoul-sprite
description: Draw or fix a code-generated sprite in Seoul Crashers (characters, vehicles, street furniture, icons, effects) by looking at it magnified instead of by eye in the source. Use it when the request is about how something looks on screen — silhouettes, colours, readability, "you can't tell what it is", "it looks like a blob".
---

# Working on sprites

Every sprite is born from paths on an offscreen canvas in `src/render/sprites.js`, drawn at 2×
(`SS`) and cached by key. Since the graphics rework many have a PNG from `assets/` on top, and the
code drawing stays as the fallback (`?procedurale`): to generate or replace a PNG, and for the style
to keep, follow the `seoul-grafica` skill. A practical rule: on screen a character is twenty pixels
tall, so detail doesn't matter, the **silhouette** does — and the silhouette can only be judged by
magnifying it.

```bash
node .claude/tools/sprite.mjs --expr "getHeroSprite(2,'aim')" --scale 8 --out /tmp/hero.png
node .claude/tools/sprite.mjs --expr "[0,1,2,3].map(f => getHeroSprite(f,'walk'))" --scale 6 --cols 4 --out /tmp/walk.png
node .claude/tools/sprite.mjs --expr "WEAPON_IDS.map(getWeaponIcon)" --scale 6 --out /tmp/icons.png
node .claude/tools/sprite.mjs --expr "getPedSprite('swat',0,2)" --scale 10 --bg '#2a2f36'
```

All of `sprites.js`'s exports plus `WEAPON_IDS` are in scope in the expression. Pick the background
**like the one the object will really live on**: a black silhouette reads on light tarmac and
disappears on dark tarmac, which is how the protagonist ended up looking like a generic helmet.

Then look at it in the scene too, which is where it matters:

```bash
node .claude/tools/probe.mjs --seconds 5 --shot /tmp/scene.png --zoom 2 --clip 500,250,320,220
```

## What this project has already learned

- **Convention**: every sprite faces +x (angle 0 = east).
- **The cache is keyed**: if you change the drawing but not the key, a page that's already open shows
  the old one. Reloading is enough; inside `sprite.mjs` it's always fresh.
- **Don't stretch tall objects.** A street lamp scaled along the projection vector turns into a
  stick: the pole has to be drawn by hand in `scene.drawProp`, and the sprite stays just the lamp.
- **Sign sizes are computed in world pixels** and then brought back into texture space: the façade
  mapping is anisotropic and would distort everything.
- **Three marks are enough to recognize a character from above**: shoulders wider than the others,
  a band of colour pointing forward (it also works as an arrow), a light accent on the head that
  separates it from the dark body.
- **HUD icons need lightening**: weapons are drawn almost black and disappear on a dark panel.
  `getWeaponIcon` does it with `source-atop`, which only tints pixels already drawn and keeps the
  silhouette.
- If you add a sprite that will appear often, put it in `preloadSprites()`: the first encounter
  mustn't cost a stutter.
