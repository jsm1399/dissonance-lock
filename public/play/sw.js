const CACHE = "dissonance-lock-v2.53";
const ASSETS = [
  "./",
  "./icon-192.png",
  "./icon-512.png",
  "./index.html",
  "./js/core/laws/arrive.js",
  "./js/lab/patch.js", "./js/lab/witness.js", "./js/lab/experiment.js", "./js/lab/rivals.js", "./js/lab/mindroom.js", "./js/lab/written.js", "./js/lab/deep.js", "./js/lab/born.js", "./js/lab/machine.js", "./js/lab/far.js", "./js/lab/contact.js", "./js/lab/engine.js",
  "./js/core/laws/audit.js",
  "./js/core/laws/epoch.js",
  "./js/core/laws/fit.js",
  "./js/core/laws/index.js",
  "./js/core/laws/laws.js",
  "./js/core/strata/clock.js",
  "./js/core/strata/dissonance.js",
  "./js/core/strata/feedback.js",
  "./js/core/strata/fermat.js",
  "./js/core/strata/index.js",
  "./js/core/strata/ledger.js",
  "./js/core/strata/locate.js",
  "./js/core/strata/propagate.js",
  "./js/core/strata/tree.js",
  "./js/core/strata/vec.js",
  "./js/core/strata/zeta.js",
  "./js/game/gen.js",
  "./js/game/levels.js",
  "./js/game/lore.js",
  "./js/game/main.js",
  "./js/lab/habitat.js", "./js/lab/caller.js", "./js/lab/knower.js", "./js/lab/instrument.js",
  "./js/lab/habitatview.js",
  "./js/game/pad.js",
  "./js/game/render.js",
  "./js/game/rng.js",
  "./js/game/save.js",
  "./js/game/sfx.js",
  "./js/game/state.js",
  "./js/game/tutorial.js",
  "./js/lab/bulk.js",
  "./js/lab/ablink.js",
  "./js/lab/court.js",
  "./js/lab/forge.js",
  "./js/lab/effects.js",
  "./js/lab/fork.js",
  "./js/lab/skyplanet.js",
  "./js/lab/sun.js",
  "./js/lab/warp.js", "./js/lab/eclipse.js", "./js/lab/horizon.js", "./js/lab/approach.js", "./js/lab/both.js", "./js/lab/whole.js", "./js/lab/race.js", "./js/lab/leak.js", "./js/lab/yours.js", "./js/lab/galaxy.js", "./js/lab/dwarf.js", "./js/lab/cluster.js", "./js/lab/every.js", "./js/lab/doubt.js", "./js/lab/errors-data.js", "./js/lab/sparc-data.js", "./js/lab/universe.js", "./js/lab/wormhole.js", "./js/lab/orbit.js", "./js/lab/ride.js", "./js/lab/stages.js", "./js/lab/homecoming.js", "./js/lab/skystars.js", "./js/lab/realstar.js", "./js/lab/weigh.js", "./js/lab/fall.js",
  "./js/lab/lab.js",
  "./js/lab/lines.js",
  "./js/lab/mercury.js",
  "./js/lab/observatory.js",
  "./js/lab/shelf.js",
  "./js/lab/slice.js",
  "./js/lab/spacetime.js",
  "./js/lab/trials.js",
  "./js/lab/wrap.js",
  "./js/lab/world.js",
  "./manifest.webmanifest"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
        return res;
      })
      .catch(() => caches.match(r).then((m) => m || caches.match("./index.html"))),
  );
});
