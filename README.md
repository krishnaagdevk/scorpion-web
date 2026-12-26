# InterviewNote website

Static site plus one Cloudflare Pages Function (`functions/api`). No build step.

## Prices and downloads

Prices and download links are edited in the server's `/admin` page. For the links, upload the installers
to Cloudflare R2 and paste each file's public `https://` address. Use builds made with the pass lock on
(`--license=public`), never the `-personal` ones.

## Preview

    npx serve .

## Publish

From the `scorpion-server` folder:

    npm run deploy:web

It publishes this folder including `functions/`, which fetches prices and download links from the server.
Do not run `wrangler pages deploy` from another folder and do not drag the files into the dashboard: both
leave `functions/` out, and the site then shows only the free trial and no download.

Check afterwards: https://interviewnote.tech/api/status must show prices, not a web page.
