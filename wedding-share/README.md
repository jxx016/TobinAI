# Wedding Album

Guest photo and video sharing for John & Agnes. Guests scan the table-card QR, upload from their phones, and browse the shared gallery. The couple uses a private host link to edit names, download files, and print the QR card.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The couple view is [http://localhost:3000/host](http://localhost:3000/host). The printable card is [http://localhost:3000/card](http://localhost:3000/card).

Local data lives in `.pglite/`. Production hosting uses Postgres through `DATABASE_URL` and stores media bytes in the database, because local disk does not survive a restart.

## Admin

`/admin/login` uses `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `SESSION_SECRET`. Guests upload with a name and can choose public contest entries or private couple-only shares. John can tag categories in admin. Hidden and private photos stay out of the public gallery.

## Netlify

Set the site base directory to `wedding-share`. Add `DATABASE_URL` in Netlify environment variables with Builds and Functions scopes. Also set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `SESSION_SECRET` for Functions and Runtime. Do not put secrets in `netlify.toml`.

Guest files are uploaded in 3 MB pieces so they fit Netlify Function request limits. Media is served in 2 MB ranges so photos and videos can play back.

## Limits

- Photos: JPEG, PNG, WebP, GIF, HEIC up to 25 MB
- Videos: MP4, MOV, WebM up to 100 MB
- Guest name is required
- Guest message is optional for public and private shares
- Private shares need a name and either a message or a photo
- Up to 8 files in a guest batch
- Album cap: 500 files or 4.5 GB
