# Vietnam weather

The weather around Vietnam for travellers deciding where to go next: 17 places from the northern mountains to the southern islands, for today and the nine days after. Pick a day and every place changes at once. Open a place for its hours, its night low, its rain and, in the mountains, whether the views are likely to show.

It is a web app that installs on a phone and keeps working with no connection, showing the last forecast it fetched and saying when that was. There is no account, no tracking, no adverts and no build step: the files in this folder are the whole app.

Address: https://thomasfyg.github.io/vietnam-weather/

## Install it on a phone

- Android (Chrome or Samsung Internet): open the address, then tap the install button in the top bar, or use the browser menu and choose "Install app" or "Add to Home screen".
- iPhone (Safari): open the address, tap Share, then "Add to Home Screen".

## The forecast

[Weather data by Open-Meteo.com](https://open-meteo.com/), used under the [Creative Commons Attribution 4.0 licence](https://creativecommons.org/licenses/by/4.0/). The app asks Open-Meteo directly from the phone, with no key, for all places in one request. It rounds the figures and sums them up in words (sky, rain, mountain views); that wording is the app's own. Open-Meteo's free service is for non-commercial use.

- All times are Vietnam time, whatever the phone is set to.
- The app looks for a newer forecast when it is opened or brought back to the front, if the one it has is more than 20 minutes old. The refresh button works at most once a minute.
- An answer is checked (the right places in the right order, sensible numbers, dates that start today) before it replaces the saved forecast.
- With no connection the last forecast is shown, marked "Saved", with the time it was fetched. Days that have passed drop off. A reading for "now" is only shown from a forecast fetched in the last 90 minutes.
- The app has no sample or built-in weather. Before the first forecast arrives it shows none.

How the words are chosen:

- Sky: from the daylight hours only (sunrise to sunset), so a foggy dawn does not hide a sunny day. Thin cloud very high up, which the sun shines through, does not count as "cloudy".
- Rain: one word from the day's amount and chance together. The amount is only printed beside a wet word, and the chance only when it is 30% or more.
- Mountain views (Sapa, Dong Van, Da Lat): an hour counts as "in cloud" when you can see less than 1 km, when fog is forecast, or when low cloud covers 95% or more of the sky; as "clear" when you can see 4 km or more. The longest clear stretch of the day gives the times.
- Cold night: a low of 12° or less.

## Fonts

Barlow Condensed and Be Vietnam Pro, both under the SIL Open Font License 1.1. The font files and their licences are in `fonts/` (from the Fontsource packages).

## Files

- `index.html`, `app.css`, `app.js`: the app. The rules are in the block marked PURE LOGIC in `app.js`.
- `sw.js`: keeps the app's files on the phone for offline use.
- `manifest.webmanifest`, `icons/`: name, colours and icons for installing. `icons/og.png` is the picture shown when the link is shared.
- `.nojekyll`: tells GitHub Pages to serve the files as they are.

## Publishing a change

Change the files, then change `VERSION` at the top of `sw.js` (for example from `v1` to `v2`). Phones pick up the new version in the background and use it the next time the app is opened.

If the app moves to another address, change the two lines marked in the `<head>` of `index.html`, the address above, and `id` in `manifest.webmanifest`.

Another app (the dong converter) lives on the same site in its own folder. This app keeps to its own: its saved data and its offline files all carry the name `vnweather`, and it never clears anything else.
