# Wenbo Lu

[Personal homepage](https://wenboluu.github.io/) with About, Research and Life. GitHub Pages serves the root of main directly.

Use Node 18+ and Python 3. Run `npm run preview` and open http://127.0.0.1:4183/ locally. No package installation is needed. Append `?static=1` for the reading edition.

Edit publications.js, research-figures.js and life-stories.js for content. Edit the introduction in source.html. Run `npm run content` to refresh the reading edition, then `npm run pages` and `npm test`. Commit index.html and the generated gallery-*-HASH.js modules with each release.

## Credits

Tabler Icons and Three.js use MIT licenses. Inter uses OFL. Map relief uses Natural Earth coastlines and ETOPO1 elevations from [Worldsmith](https://github.com/TheDatawiz-dot/Worldsmith). Travel photos by Wenbo Lu. Publication figures from the linked works and [state-free policy demonstration](https://statefreepolicy.github.io/).

## Staged opening preview

Run `npm ci` and `npm run build` to generate the optimized static site under
`preview/`. Open /source.html to check the source without a build. The build checks
that the decoded area-light lookup table matches every original bit.

For a local comparison, export commit 02099e5 to a separate directory and run
`node tools/bench.mjs /path/to/export 4194`. Restart after building. Open
`http://127.0.0.1:4194/bench.html?runs=noononnono` in a foreground desktop tab.
Lowercase n and o select new and old with gzip. Uppercase uses raw transfers.
The server shares 20 Mbps across requests and delays each by 35 ms. The
browser bypasses HTTP and arm geometry caches but retains its process and GPU
driver caches. No DNS or TLS is simulated.

Rows start with mode, first contentful paint, portrait-ready (gallery-ready
for the baseline), and gallery-ready in milliseconds from navigation.
These are GPU readiness markers, not measurements of display scanout or
the end of the 3.64 s animation. The final column counts completed
subresources in KiB at portrait-ready, excluding the document.
