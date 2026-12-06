# Hunter dashboard demo

`site-public/hunter-demo/` is the Hunter dashboard from `growthcontrol-platform` (`operations/blacktax-hunter-dashboard`), published at `/hunter-demo/` and embedded on `/agents/hunter/`.

- `dashboard.js`, `dashboard.css` and `index.html` are generated from the dashboard's own source. Do not edit them by hand.
- `demo-data.js` (source: this folder) answers the dashboard's requests in the browser with synthetic data. No real ad account is read.
- Client names and internal comments are removed by the generator. Campaign editing answers "preview mode".

Refresh after the dashboard changes:

```sh
node scripts/hunter-demo/build.mjs /path/to/growthcontrol-platform [hunter-version]
```

Then open `/hunter-demo/` locally, check the console for errors, and commit the regenerated files.
