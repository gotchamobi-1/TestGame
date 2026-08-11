# 8 Ball

A canvas pool game. No backend, no dependencies at runtime — Vite builds it to
static files and nginx serves them.

Aim with the mouse; how far the pointer sits from the cue ball sets the power.
Click to shoot. Pot the 8 ball last.

## Local

```
npm install
npm run dev
```

## Build

```
npm run build
```

Output lands in `dist/`.

## Deployment

Built and hosted by [g!Host](https://gialyze.com/g-host). g!Host detects the
`vite` dependency plus the `build` script and uses its `node-static` recipe —
Node builds the bundle, nginx serves `dist` on port 80. There is no Dockerfile
in this repo on purpose: the point is that it doesn't need one.
