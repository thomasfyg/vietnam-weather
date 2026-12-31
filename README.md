# Vietnam weather

The weather around Vietnam for travellers deciding where to go next: 17 places from the northern mountains to the southern islands, for today and the nine days after. It opens on a map of the country with the weather beside each place; the same places as a list are one tap away. Pick a day and every place changes at once. Open a place for its hours, its night low, its rain and, in the mountains, whether the views are likely to show.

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

## The map

The first screen is a map of Vietnam with a dot where each of the 17 places is and a label beside it: the sky by day, the high, the low, and for Sapa, Dong Van and Da Lat a few words on when mountain views are likely. The land is pale sand on a soft blue sea with a green coast, the dots are one teal and the lines and the labels' edges a neutral grey, so that the weather and the temperatures are what stands out. Tap a label to open the place. The Map / List switch under the day picker is remembered on the phone.

- Map outline from Natural Earth (naturalearthdata.com), which is in the public domain. Only Vietnam's own outline is drawn: no neighbours, no borders of theirs, no place that is not in the list.
- The outline and the dots are put on the page by one function (`mapXY` in `app.js`), with longitude scaled by the cosine of 16 degrees, so a dot sits where the place truly is.
- The places crowd (Da Nang and Hoi An are 9 pixels apart on a phone), so each label is moved into free space, the sea or the far side of the land border, and tied to its dot by a line. The app works out the labels' places for the screen's width and text size (`mapLayout`): no label covers another label, a dot or another label's line, and none leaves the map.
- Bigger phone text makes the labels bigger as far as the map has room: in full from about 400 px of width at 130%, partly on narrower phones, and never smaller than the usual size. When the map would have to draw them under three quarters of the phone's text size, the app shows the list instead and says so.
- The outline in `index.html` and the text measures in `app.js` are written by a script kept with the tests (`build-map.js`), from Natural Earth's file and from the font files here. They are not edited by hand.

## Colours

The app has one look, a light one, and keeps it when the phone is in dark mode: white cards, dark neutral text, a pale sky with green hills in the header, and one teal for whatever is chosen. All the colours are in the one `:root` block at the top of `app.css`; the browser's bar and the splash screen take the sky colour from `index.html` and `manifest.webmanifest`. The page tells browsers it is light only, so that a phone in dark mode does not darken it by itself.

## Fonts

Barlow Condensed and Be Vietnam Pro, both under the SIL Open Font License 1.1. The font files and their licences are in `fonts/` (from the Fontsource packages).

## Files

- `index.html`, `app.css`, `app.js`: the app. The rules are in the block marked PURE LOGIC in `app.js`; the map's outline is in `index.html`, between the MAP OUTLINE marks.
- `sw.js`: keeps the app's files on the phone for offline use.
- `manifest.webmanifest`, `icons/`: name, colours and icons for installing. `icons/og.png` is the picture shown when the link is shared.
- `.nojekyll`: tells GitHub Pages to serve the files as they are.

## Publishing a change

Change the files, then change `VERSION` at the top of `sw.js` (for example from `v5` to `v6`).

How the change reaches a phone: the next time the app is opened it starts at once from the files the phone already has, and fetches the whole new set in the background. A few seconds later, when the set is complete, the app loads itself again, once, and is the new version. Nobody has to close it and open it a second time. The place that was open, the saved forecast and the stars are all kept. With no connection nothing changes: the phone keeps the version it has until it is online again.

This is done by the service worker (`sw.js`), not by the page, so it also works for phones that still have an older version of the page. It reloads only this app's own windows, never the converter's, and only when it has replaced an older version: never on a first install, and never twice for one version.

If the app moves to another address, change the two lines marked in the `<head>` of `index.html`, the address above, and `id` in `manifest.webmanifest`.

Another app (the dong converter) lives on the same site in its own folder. This app keeps to its own: its saved data and its offline files all carry the name `vnweather`, and it never clears anything else.
