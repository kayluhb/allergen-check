# Allergen Check

An Android app for people with contact allergies. It checks personal-care
products against your own allergen list, the way the ACDS CAMP app does, but
it also keeps a history of every check, and it can read an ingredient list
from a photo or pasted text as well as from a barcode.

Each result is one of:

- **Contains your allergen** (red)
- **Can't tell** (grey): the ingredient list is missing or looks incomplete
- **Check these** (amber): related or cross-reacting ingredients, or something
  Gemini thinks looks related
- **No matches found** (green)

Red results come only from plain text matching against the allergen list.
Gemini can only add amber suggestions. It can't hide a match.

## Data sources and limits

- **Barcodes:** [Open Beauty Facts](https://world.openbeautyfacts.org), an
  open database. Its coverage of US products is patchy. When a product is
  missing, the app asks for a label photo and remembers those ingredients for
  the next scan.
- **This is not CAMP.** ACDS's CAMP database is proprietary, so none of its
  data is used here.
- **Allergen list:** you choose yours from a library of common patch-test
  allergens (`src/core/presets.ts`, drawn from DermNet NZ and the
  cosmetic-allergy literature) and edit it under Settings → Edit allergen
  list. The presets are starting points, not medical advice.
- **Label reading:** done on the phone with Google ML Kit. It's free and
  offline, with no key or limits. Gemini reads the label only when the phone
  finds no text, or when you tap "Read with Gemini instead".
- **Gemini (optional):** with your own API key, it adds amber "check this"
  suggestions and can read labels the phone can't. If the chosen model is busy
  it falls back to `gemini-3.1-flash-lite` once. On Google's free tier, the
  photos and text you send may be used by Google to improve its products.
- **This app doesn't replace your dermatologist.** Always read the physical
  label.

## One-time setup

1. Create a free account at https://expo.dev/signup.
2. Run `npx eas-cli@latest login` in this folder.
3. If you forked this repo, remove `owner`, `extra.eas.projectId` and
   `updates.url` from `app.json`, then run `npx eas-cli@latest init` and
   `npx eas-cli@latest update:configure` to link your own Expo project.
4. Optional: get a free Gemini API key at https://aistudio.google.com/apikey.

## Build and install

```bash
npx eas-cli@latest build -p android --profile preview
```

The build runs in Expo's cloud and takes a few minutes. You don't need
Android Studio. When it finishes:

1. Open the link it prints on the phone and download the APK.
2. Allow installs from that source when Android asks.
3. Install the app.

On first launch, tap **Choose allergens** and add yours from the library. If
you have a Gemini key, paste it in **Settings**.

## Updating the app without a rebuild

Most changes, meaning anything in `src/` (screens, matching, prompts), ship as
an over-the-air update:

```bash
npx eas-cli@latest update --channel preview --environment preview --message "what changed"
```

The phone downloads the update the next time the app opens and uses it from
the launch after that. Fully close and reopen the app twice to see it right
away.

You need a new build (`eas build`, above) when you add or upgrade a native
library, change permissions, or edit plugins in `app.json`. The app uses
`runtimeVersion: fingerprint`, so an update can only reach builds whose native
code matches. If an update needs native changes, it won't install on an older
build, and the app won't crash.

## Website sync

`web/` is a Cloudflare Worker that keeps a copy of your history, allergen list,
saved products and settings in a D1 database, and serves a website for seeing
and editing them on a computer. Edits on either side sync both ways: the newer
edit wins, and a delete always wins. Label photos and the Gemini key stay on
the phone.

The phone syncs on launch, when it comes back to the foreground, and a few
seconds after any change. The website refreshes every 30 seconds and when you
switch back to its tab. To connect the phone, go to Settings → Website sync and
enter the site's address and the access token.

The access token is the Worker secret `SYNC_TOKEN`. It's kept in
`~/.config/allergen-check/secrets.env`, outside the repo.

```bash
cd web
npm install
npm run check           # types, lint, formatting
npm test                # sync API tests against a local D1
npm run db:migrate      # apply migrations/ to the remote D1 database
npx cf deploy --secrets-file ~/.config/allergen-check/secrets.env
```

For local development, put `SYNC_TOKEN=<anything>` in `web/.dev.vars`, run
`npm run db:migrate:local`, then run `npx cf dev`.

## Development

```bash
npm test            # unit tests (matcher, verdict, OBF + Gemini clients, pipeline)
npm run typecheck   # tsc --noEmit
npm run bundle      # checks the Android JS bundle compiles
```

The safety-critical code is plain TypeScript in `src/core/`:

- `normalize.ts`
- `match.ts`
- `verdict.ts`
- `presets.ts`
- `runCheck.ts`

The screens are in `src/app/` (Expo Router).

## Manual test checklist (on the phone)

- [ ] Scan a product that's in Open Beauty Facts and get a result.
- [ ] Scan a product that isn't in the database, photograph its label, and
      check it. Scan it again: the app uses your photo's ingredients.
- [ ] Photograph a label that contains one of your allergens: red.
- [ ] Photograph a label with only a related ingredient from your list: amber.
- [ ] Paste an ingredient list: result.
- [ ] History shows all of the above, and search finds one by name.
- [ ] Turn off "Fragrance cross-reactors" and re-check something with
      "Fragrance": the fragrance flag goes away.
- [ ] Edit the allergen list, re-check an old result: a new check is saved
      with the new list.
- [ ] Remove the API key: barcode, paste and photo checks still work (photos
      are read on the phone), and results say the AI review didn't run.
