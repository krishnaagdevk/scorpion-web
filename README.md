# InterviewNote website

Static site: download buttons and pricing. No build step.

## Before publishing

In `app.js` set `LIVE_SERVER_URL` to the pass server's address. That is the only code change.

Prices and download links are edited in the server's `/admin` page. For the links, upload the installers
to Cloudflare R2 and paste each file's public `https://` address. Use builds made with the pass lock on
(`--license=public`), never the `-personal` ones.

## Preview

    npx serve .

## Publish

Cloudflare dashboard -> Workers & Pages -> Create -> Pages -> Upload assets, and upload this folder.
Then add your domain under Custom domains.
