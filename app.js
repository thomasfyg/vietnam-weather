/* Vietnam weather. One file, no build step.
   1. PURE LOGIC: the places, Vietnam time, checking the forecast service's answer, and the rules that turn hours of
      numbers into words (sky, rain, mountain views). No page, no network, no clock of its own: the tests load it.
   2. FORECAST KEEPER: fetches the forecast, keeps the last good one on the phone, decides when to look again.
   3. THE PAGE.
   The app never shows weather it did not get from the forecast service: there is no sample or built-in forecast. */
"use strict";

/* ===== PURE LOGIC START ===== */
const Pure = (() => {
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const VN_OFFSET = 7 * HOUR;            // Vietnam is UTC+7 all year
  const FRESH = 20 * MIN;                // a saved forecast younger than this is not fetched again by itself
  const NOW_MAX = 90 * MIN;              // older than this, the "now" reading is not shown
  const MANUAL_GAP = MIN;                // the refresh button: at most once a minute
  const FAIL_GAP = 5 * MIN;              // after a failed look-up, wait before looking again without being asked
  const DAYS = 10, LESS_SURE_FROM = 7;   // days 8 to 10 (index 7 on) are less certain

  /* north to south. height in metres. mountain: a place where "will I see the view?" is the question. */
  const PLACES = [
    {id: "hanoi", name: "Hanoi", vi: "Hà Nội", note: "City", lat: 21.0285, lon: 105.8542, height: 19, region: "north"},
    {id: "sapa", name: "Sapa", vi: "Sa Pa", note: "Mountain town", lat: 22.3364, lon: 103.8438, height: 1514, region: "north", mountain: true},
    {id: "ha-giang", name: "Ha Giang", vi: "Hà Giang", note: "Town at the foot of the mountains", lat: 22.8233, lon: 104.9836, height: 112, region: "north"},
    {id: "dong-van", name: "Dong Van", vi: "Đồng Văn", note: "Mountain town on the Ha Giang loop", lat: 23.2780, lon: 105.3620, height: 1062, region: "north", mountain: true},
    {id: "ha-long", name: "Ha Long Bay", vi: "Vịnh Hạ Long", note: "Coast", lat: 20.9550, lon: 107.0500, height: 5, region: "north"},
    {id: "ninh-binh", name: "Ninh Binh", vi: "Ninh Bình", note: "Countryside", lat: 20.2506, lon: 105.9745, height: 10, region: "north"},
    {id: "phong-nha", name: "Phong Nha", vi: "Phong Nha", note: "Caves", lat: 17.6103, lon: 106.3089, height: 6, region: "centre"},
    {id: "hue", name: "Hue", vi: "Huế", note: "City", lat: 16.4637, lon: 107.5909, height: 7, region: "centre"},
    {id: "da-nang", name: "Da Nang", vi: "Đà Nẵng", note: "Beach city", lat: 16.0600, lon: 108.2450, height: 7, region: "centre"},
    {id: "hoi-an", name: "Hoi An", vi: "Hội An", note: "Old town and beach", lat: 15.8801, lon: 108.3380, height: 5, region: "centre"},
    {id: "nha-trang", name: "Nha Trang", vi: "Nha Trang", note: "Beach city", lat: 12.2388, lon: 109.1967, height: 7, region: "south"},
    {id: "da-lat", name: "Da Lat", vi: "Đà Lạt", note: "Mountain city", lat: 11.9404, lon: 108.4583, height: 1507, region: "south", mountain: true},
    {id: "mui-ne", name: "Mui Ne", vi: "Mũi Né", note: "Beach", lat: 10.9333, lon: 108.2833, height: 2, region: "south"},
    {id: "ho-chi-minh-city", name: "Ho Chi Minh City", vi: "Thành phố Hồ Chí Minh", note: "City", lat: 10.7769, lon: 106.7009, height: 12, region: "south"},
    {id: "mekong-delta", name: "Mekong Delta", vi: "Cần Thơ", note: "Can Tho, on the river", lat: 10.0341, lon: 105.7876, height: 9, region: "south"},
    {id: "phu-quoc", name: "Phu Quoc", vi: "Phú Quốc", note: "Island", lat: 10.2167, lon: 103.9593, height: 7, region: "south"},
    {id: "con-dao", name: "Con Dao", vi: "Côn Đảo", note: "Island", lat: 8.6833, lon: 106.6083, height: 7, region: "south"}
  ];
  const REGIONS = [["north", "North"], ["centre", "Centre"], ["south", "South"]];
  const placeById = id => PLACES.find(p => p.id === id) || null;

  /* ---- the request. One call for every place; the answer is a list in the same order. ---- */
  const API = "https://api.open-meteo.com/v1/forecast";
  const CURRENT = ["temperature_2m", "apparent_temperature", "relative_humidity_2m", "weather_code", "is_day", "precipitation", "wind_speed_10m", "visibility", "cloud_cover_low", "cloud_cover_mid"];
  const HOURLY = ["temperature_2m", "apparent_temperature", "precipitation", "precipitation_probability", "weather_code", "cloud_cover_low", "cloud_cover_mid", "visibility", "wind_speed_10m", "is_day"];
  const DAILY = ["temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "apparent_temperature_min", "precipitation_sum", "precipitation_probability_max", "wind_speed_10m_max", "uv_index_max", "sunrise", "sunset"];
  function buildUrl(places) {
    const ps = places || PLACES;
    return API + "?latitude=" + ps.map(p => p.lat.toFixed(4)).join(",") + "&longitude=" + ps.map(p => p.lon.toFixed(4)).join(",") +
      "&current=" + CURRENT.join(",") + "&hourly=" + HOURLY.join(",") + "&daily=" + DAILY.join(",") +
      "&timezone=Asia/Ho_Chi_Minh&forecast_days=" + DAYS;
  }

  /* ---- Vietnam time, whatever the phone is set to ---- */
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DOW_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MON_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const two = n => (n < 10 ? "0" : "") + n;
  function vn(ms) {
    const d = new Date(ms + VN_OFFSET);
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return {y, m, d: day, h: d.getUTCHours(), min: d.getUTCMinutes(), dow: d.getUTCDay(), date: y + "-" + two(m) + "-" + two(day)};
  }
  const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(dayNumber(s));
  function dayNumber(date) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN; }
  function addDays(date, n) { const d = new Date((dayNumber(date) + n) * DAY); return d.getUTCFullYear() + "-" + two(d.getUTCMonth() + 1) + "-" + two(d.getUTCDate()); }
  function dateParts(date) { const d = new Date(dayNumber(date) * DAY); return {y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay()}; }
  /* the service's times are Vietnam clock times with no offset, like "YYYY-MM-DDT08:15". Never hand one to new Date(). */
  function localMinutes(s) { const m = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})$/.exec(String(s)); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; }
  function localToMs(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(s));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - VN_OFFSET : NaN;
  }
  function clock(h, min) { return (h % 12 === 0 ? 12 : h % 12) + ":" + two(min) + (h < 12 ? " AM" : " PM"); }
  function hourLabel(h) { h = ((h % 24) + 24) % 24; return (h % 12 === 0 ? 12 : h % 12) + (h < 12 ? " AM" : " PM"); }
  function clockOfMinutes(mins) { return mins == null ? null : clock(Math.floor(mins / 60), mins % 60); }
  function shortDay(date) { const p = dateParts(date); return DOW[p.dow] + " " + p.d + " " + MON[p.m - 1]; }
  function longDay(date) { const p = dateParts(date); return DOW_LONG[p.dow] + " " + p.d + " " + MON_LONG[p.m - 1]; }
  /* what the day picker says: "Today", then the weekday */
  function pickLabel(date, today) { return date === today ? "Today" : DOW[dateParts(date).dow]; }
  function dayName(date, today) { return date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : DOW_LONG[dateParts(date).dow]; }
  /* "8:24 AM", "yesterday, 8:24 AM", "Wed 30 Dec, 8:24 AM": when the forecast was fetched, in Vietnam time */
  function whenText(at, now) {
    const a = vn(at), n = vn(now), t = clock(a.h, a.min), gap = dayNumber(n.date) - dayNumber(a.date);
    return gap === 0 ? t : gap === 1 ? "yesterday, " + t : shortDay(a.date) + ", " + t;
  }

  /* ---- checking the service's answer before it may replace the saved forecast ---- */
  const num = x => typeof x === "number" && isFinite(x);
  const RANGE = {temp: [-40, 55], rain: [0, 1500], pct: [0, 100], code: [0, 99], vis: [0, 1000000], wind: [0, 400], flag: [0, 1], uv: [0, 25]};
  const within = (x, r) => x === null || x === undefined || (num(x) && x >= r[0] && x <= r[1]);
  function series(src, key, len, range, whole) {
    const a = src && src[key];
    if (!Array.isArray(a) || a.length !== len) throw new Error("no " + key);
    return a.map(x => { if (!within(x, range) || (whole && x != null && x % 1 !== 0)) throw new Error("odd " + key); return x == null ? null : x; });
  }
  function times(src, key, days) {
    const a = src && src[key];
    if (!Array.isArray(a) || a.length !== days.length) throw new Error("no " + key);
    return a.map((s, i) => { if (s == null) return null; const m = localMinutes(s); if (m == null || String(s).slice(0, 10) !== days[i]) throw new Error("odd " + key); return m; });
  }
  /* json: the service's answer for `places` (a list in the same order; one place alone comes as an object).
     Returns {ok: true, data} in the compact shape the app keeps, or {ok: false, reason}. */
  function readAnswer(json, now, places) {
    const ps = places || PLACES;
    try {
      if (json && !Array.isArray(json) && json.error) throw new Error("service said: " + String(json.reason).slice(0, 80));
      const list = Array.isArray(json) ? json : json && typeof json === "object" && ps.length === 1 ? [json] : null;
      if (!list || list.length !== ps.length) throw new Error("wrong number of places");
      const today = vn(now).date;
      let days = null;
      const out = list.map((a, i) => {
        const p = ps[i];
        if (!a || typeof a !== "object") throw new Error("empty place");
        if (!num(a.latitude) || !num(a.longitude) || Math.abs(a.latitude - p.lat) > 0.15 || Math.abs(a.longitude - p.lon) > 0.15) throw new Error("places out of order: " + p.id);
        const d = a.daily, h = a.hourly;
        if (!d || !h || !Array.isArray(d.time) || d.time.length < 1 || d.time.length > 16) throw new Error("no days");
        d.time.forEach((s, k) => { if (!isDate(s) || (k && dayNumber(s) !== dayNumber(d.time[0]) + k)) throw new Error("odd dates"); });
        if (days) { if (days.join() !== d.time.join()) throw new Error("places disagree on dates"); } else days = d.time.slice();
        const gap = dayNumber(today) - dayNumber(days[0]);
        if (gap !== 0 && gap !== 1) throw new Error("dates do not start today");
        const n = days.length, hn = n * 24;
        if (!Array.isArray(h.time) || h.time.length !== hn) throw new Error("wrong number of hours");
        for (let k = 0; k < hn; k += 1) if (h.time[k] !== days[(k / 24) | 0] + "T" + two(k % 24) + ":00") throw new Error("odd hours");
        const hourly = {
          temp: series(h, "temperature_2m", hn, RANGE.temp), feel: series(h, "apparent_temperature", hn, [-60, 70]),
          rain: series(h, "precipitation", hn, RANGE.rain), pct: series(h, "precipitation_probability", hn, RANGE.pct),
          code: series(h, "weather_code", hn, RANGE.code, true), low: series(h, "cloud_cover_low", hn, RANGE.pct), mid: series(h, "cloud_cover_mid", hn, RANGE.pct),
          vis: series(h, "visibility", hn, RANGE.vis), wind: series(h, "wind_speed_10m", hn, RANGE.wind), day: series(h, "is_day", hn, RANGE.flag, true)
        };
        if (hourly.temp.slice(0, 48).filter(x => x != null).length < Math.min(24, hn)) throw new Error("too many gaps");
        const daily = {
          hi: series(d, "temperature_2m_max", n, RANGE.temp), lo: series(d, "temperature_2m_min", n, RANGE.temp),
          feelHi: series(d, "apparent_temperature_max", n, [-60, 70]), feelLo: series(d, "apparent_temperature_min", n, [-60, 70]),
          mm: series(d, "precipitation_sum", n, RANGE.rain), pct: series(d, "precipitation_probability_max", n, RANGE.pct),
          wind: series(d, "wind_speed_10m_max", n, RANGE.wind), uv: series(d, "uv_index_max", n, RANGE.uv),
          rise: times(d, "sunrise", days), set: times(d, "sunset", days)
        };
        daily.hi.forEach((x, k) => { if (x != null && daily.lo[k] != null && daily.lo[k] > x + 0.5) throw new Error("low above high"); });
        let cur = null;
        const c = a.current;
        if (c && typeof c === "object" && !isNaN(localToMs(c.time))) {
          if (!within(c.temperature_2m, RANGE.temp) || !within(c.apparent_temperature, [-60, 70]) || !within(c.relative_humidity_2m, RANGE.pct) || !within(c.weather_code, RANGE.code) ||
            !within(c.is_day, RANGE.flag) || !within(c.precipitation, RANGE.rain) || !within(c.wind_speed_10m, RANGE.wind) || !within(c.visibility, RANGE.vis) || !within(c.cloud_cover_low, RANGE.pct) || !within(c.cloud_cover_mid, RANGE.pct)) throw new Error("odd current reading");
          const v = x => x == null ? null : x;
          cur = {time: c.time, temp: v(c.temperature_2m), feel: v(c.apparent_temperature), hum: v(c.relative_humidity_2m), code: v(c.weather_code), day: v(c.is_day), rain: v(c.precipitation), wind: v(c.wind_speed_10m), vis: v(c.visibility), low: v(c.cloud_cover_low), mid: v(c.cloud_cover_mid)};
        }
        return {id: p.id, elev: num(a.elevation) ? Math.round(a.elevation) : null, cur, h: hourly, d: daily};
      });
      return {ok: true, data: {v: 2, at: now, days, places: out}};
    } catch (e) {
      return {ok: false, reason: String(e && e.message || e)};
    }
  }
  /* what came back out of the phone's storage: the same shape, or nothing */
  function cleanSaved(x, places) {
    const ps = places || PLACES;
    try {
      if (!x || x.v !== 2 || !num(x.at) || !Array.isArray(x.days) || !x.days.length || !x.days.every(isDate) || !Array.isArray(x.places) || x.places.length !== ps.length) return null;
      const n = x.days.length;
      for (let i = 0; i < ps.length; i += 1) {
        const p = x.places[i];
        if (!p || p.id !== ps[i].id || !p.h || !p.d) return null;
        for (const k of ["temp", "feel", "rain", "pct", "code", "low", "mid", "vis", "wind", "day"]) if (!Array.isArray(p.h[k]) || p.h[k].length !== n * 24) return null;
        for (const k of ["hi", "lo", "feelHi", "feelLo", "mm", "pct", "wind", "uv", "rise", "set"]) if (!Array.isArray(p.d[k]) || p.d[k].length !== n) return null;
      }
      return x;
    } catch (e) { return null; }
  }
  /* the days of a saved forecast that are not over yet: [{i, date}], i = the day's place in the forecast */
  function liveDays(data, now) {
    if (!data) return [];
    const today = dayNumber(vn(now).date);
    return data.days.map((date, i) => ({i, date})).filter(d => dayNumber(d.date) >= today);
  }
  const canShowNow = (data, now) => !!data && now - data.at >= -5 * MIN && now - data.at <= NOW_MAX;

  /* ---- hours into words ---- */
  const WET = {51: "drizzle", 53: "drizzle", 55: "drizzle", 56: "drizzle", 57: "drizzle", 61: "rain", 63: "rain", 65: "rain", 66: "rain", 67: "rain",
    80: "rain", 81: "rain", 82: "rain", 71: "snow", 73: "snow", 75: "snow", 77: "snow", 85: "snow", 86: "snow", 95: "storm", 96: "storm", 99: "storm"};
  function codeKind(c) {
    if (c == null) return null;
    if (WET[c]) return WET[c];
    return c === 45 || c === 48 ? "fog" : c === 0 || c === 1 ? "clear" : c === 2 ? "part" : "cloud";
  }
  /* The service calls it overcast (code 3) even when all of it is thin cloud, very high up, that the sun shines through.
     Then low and middle cloud together cover little of the sky, and "partly sunny" is the truer word. */
  const VEIL = 60;
  function skyKind(code, low, mid) {
    const k = codeKind(code);
    return k === "cloud" && low != null && mid != null && 100 - (100 - low) * (100 - mid) / 100 < VEIL ? "part" : k;
  }
  const isWet = k => k === "drizzle" || k === "rain" || k === "snow" || k === "storm";
  const VIEW_MIN = 4000, CLOUD_VIS = 1000, LOW_DECK = 95;
  /* one hour. inCloud: you are in fog or, in a mountain town, inside the cloud. clear: far things can be seen. */
  function hourState(p, i, h, mountain) {
    const k = i * 24 + h, a = p.h;
    const o = {h, temp: a.temp[k], feel: a.feel[k], rain: a.rain[k], pct: a.pct[k], code: a.code[k], low: a.low[k], mid: a.mid[k], vis: a.vis[k], wind: a.wind[k], day: a.day[k]};
    o.kind = skyKind(o.code, o.low, o.mid);
    const thick = o.vis != null && o.vis < CLOUD_VIS, deck = !!mountain && o.low != null && o.low >= LOW_DECK;
    o.known = o.code != null || o.vis != null;
    o.inCloud = o.known && (thick || o.kind === "fog" || deck);
    o.clear = o.known && !o.inCloud && (o.vis != null ? o.vis >= VIEW_MIN : (o.kind === "clear" || o.kind === "part") && o.low != null && o.low < 50);
    /* what the sky looks like that hour, for its small picture */
    o.look = !o.known ? null : isWet(o.kind) ? o.kind : o.inCloud ? "fog" : o.kind || "cloud";
    return o;
  }
  /* daylight: an hour counts when its middle falls between sunrise and sunset (6 AM to 6 PM when those are missing) */
  function isLight(h, rise, set) { const m = h * 60 + 30; return m >= (rise == null ? 360 : rise) && m <= (set == null ? 1080 : set); }

  /* RAIN. mm: the day's total. pct: the day's highest hourly chance. hours: the day's 24 hour states.
     One word, and whether the amount and the chance may be printed beside it without arguing with it. */
  function rainOf(mm, pct, hours) {
    const amounts = hours.map(x => x.rain).filter(x => x != null);
    if (mm == null && amounts.length) mm = amounts.reduce((a, b) => a + b, 0);
    if (mm == null && pct == null) return {level: "unknown", word: "", rank: 9, mm: null, pct: null, showMm: false, showPct: false, score: 9e6};
    const m = mm || 0, p = pct == null ? 0 : pct;
    const wetHours = hours.filter(x => (x.rain != null && x.rain >= 0.1) || isWet(x.kind)).length;
    const peak = amounts.length ? Math.max.apply(null, amounts) : null, gentle = peak != null && peak < 1;
    let level, word;
    if (m >= 20) { level = "heavy"; word = "Heavy rain"; }
    else if (m >= 0.5 && m < 10 && gentle) { level = wetHours >= 10 ? "drizzle" : m >= 2 ? "light" : "damp"; word = wetHours >= 10 ? "Drizzle most of the day" : m >= 2 ? "Light rain at times" : "A little drizzle"; }
    else if (m >= 10 || (m >= 5 && p >= 70)) { level = "rainy"; word = "Rainy"; }
    else if (m >= 2 || (m >= 0.5 && p >= 50)) { level = "showers"; word = pct != null && p < 50 ? "A few showers" : "Showers likely"; }
    else if (m >= 0.5) { level = "passing"; word = "A passing shower"; }
    else if (wetHours >= 3) { level = "damp"; word = "A little drizzle"; }
    else if (p >= 50) { level = "possible"; word = "A shower possible"; }
    else if (p >= 30) { level = "mostly"; word = "Mostly dry"; }
    else { level = "dry"; word = "Dry"; }
    const rank = {dry: 0, mostly: 1, possible: 2, damp: 3, passing: 3, light: 4, drizzle: 4, showers: 5, rainy: 6, heavy: 7}[level];
    /* when all of it falls outside the day, say so: a sunny day with drizzle at 9 PM is still a day to go out */
    const wetAt = hours.filter(x => (x.rain != null && x.rain >= 0.1) || isWet(x.kind)).map(x => x.h);
    if (level !== "drizzle" && rank >= 3 && wetAt.length) {
      if (wetAt.every(h => h >= 18)) word += " in the evening";
      else if (wetAt.every(h => h < 6)) word += " before dawn";
      else if (wetAt.every(h => h >= 18 || h < 6)) word += " after dark";
    }
    /* a wet word never sits beside a tiny chance, and a dry word never beside an amount */
    return {level, word, rank, mm: m, pct: pct == null ? null : p, wetHours, showMm: rank >= 3 && m >= 0.3, showPct: pct != null && p >= 30, score: rank * 100000 + m * 100 + p};
  }
  function mmText(m) { return m == null ? "" : (m >= 10 ? String(Math.round(m)) : String(Math.round(m * 10) / 10)) + " mm"; }
  function pctText(p) { return p == null ? "" : Math.min(95, Math.max(5, Math.round(p / 5) * 5)) + "% chance"; }
  /* "Showers likely · 4.5 mm · 60% chance" */
  function rainLine(r) { return [r.word, r.showMm ? mmText(r.mm) : "", r.showPct ? pctText(r.pct) : ""].filter(Boolean).join(" · "); }

  /* SKY for a day, from its daylight hours only (the service's own daily code is the day's worst hour: a foggy dawn
     would hide a sunny day). rain: the answer of rainOf, so that sky and rain never disagree. */
  function skyOf(light, rain) {
    const L = light.filter(x => x.known);
    if (L.length < 4) return null;
    const n = L.length, isFog = x => x.inCloud && !isWet(x.kind);
    const share = list => list.length ? list.reduce((s, x) => s + (x.inCloud || isWet(x.kind) ? 0 : x.kind === "clear" ? 1 : x.kind === "part" ? 0.5 : 0), 0) / list.length : 0;
    const fog = L.filter(x => x.inCloud).length;
    let icon, text;
    if (fog >= 0.7 * n) { icon = "fog"; text = "Foggy"; }
    else {
      const early = L.slice(0, 4).filter(isFog).length >= 2;
      let lift = 0; for (let i = 0; i < Math.ceil(n * 0.6); i += 1) if (L[i].inCloud) lift = i + 1;
      const after = L.slice(lift);
      if (early && after.length >= 3) { const s = share(after); icon = s >= 0.5 ? "fogsun" : "fog"; text = s >= 0.5 ? "Fog, then sunny" : "Fog, then cloudy"; }
      else { const s = share(L); icon = s >= 0.7 ? "sun" : s >= 0.35 ? "part" : "cloud"; text = s >= 0.7 ? "Sunny" : s >= 0.35 ? "Partly sunny" : "Cloudy"; }
    }
    const rank = rain ? rain.rank : 0, storms = L.filter(x => x.kind === "storm").length, snow = L.filter(x => x.kind === "snow").length;
    const dull = () => { if (text === "Sunny") text = "Partly sunny"; else if (text === "Fog, then sunny") text = "Fog, then brighter"; };
    /* rain that all falls after dark is told by the rain words; it does not repaint a dry day */
    if (rank > 7 || !L.some(x => isWet(x.kind) || (x.rain != null && x.rain >= 0.1))) return {icon, text};
    if (storms >= 1 && rank >= 2) return {icon: "storm", text: storms >= 3 ? "Thunderstorms" : "A thunderstorm"};
    if (snow >= 2 && rank >= 3) return {icon: "snow", text: "Snow or sleet"};
    if (rank >= 6) { icon = "rain"; if (text !== "Foggy") text = "Cloudy"; }
    else if (rank === 5) { icon = "rain"; dull(); }
    else if (rank === 4) { icon = "drizzle"; dull(); }
    else if (rank === 3 && icon === "cloud") icon = "drizzle";
    return {icon, text};
  }
  /* the small picture for one hour */
  function hourIcon(x) {
    if (!x || !x.look) return null;
    if (x.look === "clear") return x.day === 0 ? "moon" : "sun";
    if (x.look === "part") return x.day === 0 ? "moonpart" : "part";
    return x.look;
  }
  function nowWords(code, isDay, low, mid) {
    const k = skyKind(code, low, mid);
    return k == null ? "" : {clear: isDay === 0 ? "Clear" : "Sunny", part: "Partly cloudy", cloud: "Cloudy", fog: "Fog", drizzle: "Drizzle", rain: "Rain", snow: "Snow or sleet", storm: "Thunderstorm"}[k];
  }

  /* VIEWS, for mountain places, from the daylight hours. Always worded as likely: it is a forecast. */
  function viewOf(light) {
    const L = light.filter(x => x.known);
    if (L.length < 6) return null;
    const n = L.length, clear = L.filter(x => x.clear).length, cloud = L.filter(x => x.inCloud).length;
    if (clear >= n - 1) return {kind: "all", good: true, short: "Views likely all day", long: "Clear enough for mountain views all day, most likely."};
    let best = null, run = null;
    for (const x of L) {
      if (x.clear) { run = run && run.end === x.h - 1 ? {start: run.start, end: x.h} : {start: x.h, end: x.h}; if (!best || run.end - run.start > best.end - best.start) best = run; }
      else run = null;
    }
    if (!best || best.end - best.start < 1) {
      return cloud >= 0.8 * n ? {kind: "none", good: false, short: "Likely in cloud all day", long: "The town is likely to sit in cloud all day, with the views hidden."}
        : {kind: "hidden", good: false, short: "Views mostly hidden", long: "Cloud and haze are likely to hide the views for most of the day."};
    }
    const from = hourLabel(best.start), to = hourLabel(best.end + 1), dawn = best.start === L[0].h, dusk = best.end === L[n - 1].h;
    if (dawn) return {kind: "until", good: true, to: best.end + 1, short: "Views likely until about " + to, long: "Views are likely in the morning, until cloud closes in around " + to + "."};
    if (dusk) return {kind: "from", good: true, from: best.start, short: "Views likely from about " + from, long: "Fog or cloud should lift around " + from + ", with views likely after that."};
    return {kind: "window", good: true, from: best.start, to: best.end + 1, short: "Views likely about " + from + " to " + to, long: "Fog or cloud should lift around " + from + ". Views are likely until about " + to + "."};
  }

  /* ---- one place on one day: everything the page prints ---- */
  const COLD = 12, VERY_COLD = 5, HOT_FEEL = 35;
  function dayOf(data, place, i) {
    const p = data.places[PLACES.indexOf(place)], d = p.d;
    const hours = []; for (let h = 0; h < 24; h += 1) hours.push(hourState(p, i, h, place.mountain));
    const light = hours.filter(x => isLight(x.h, d.rise[i], d.set[i]));
    const rain = rainOf(d.mm[i], d.pct[i], hours);
    let coldest = null; for (const x of hours) if (x.temp != null && (coldest == null || x.temp < hours[coldest].temp)) coldest = x.h;
    const hi = d.hi[i], lo = d.lo[i], feelHi = d.feelHi[i], feelLo = d.feelLo[i];
    return {
      date: data.days[i], i, hi, lo, feelHi, feelLo, wind: d.wind[i], uv: d.uv[i], rise: d.rise[i], set: d.set[i], hours, rain,
      sky: skyOf(light, rain), view: place.mountain ? viewOf(light) : null, coldest,
      cold: lo != null && lo <= COLD, veryCold: lo != null && lo <= VERY_COLD,
      hotFeel: feelHi != null && feelHi >= HOT_FEEL && (hi == null || feelHi >= hi + 2),
      coldFeel: feelLo != null && lo != null && lo <= COLD + 2 && feelLo <= lo - 2,
      /* the forecast is for a spot far higher or lower than the town: its temperatures can't be trusted */
      doubt: !!place.mountain && p.elev != null && Math.abs(p.elev - place.height) > 200,
      lessSure: i >= LESS_SURE_FROM
    };
  }
  function degrees(t) { if (t == null) return "–"; const r = Math.round(t); return (r === 0 ? 0 : r) + "°"; }
  function windWords(kmh) { return kmh == null ? "" : kmh < 12 ? "light" : kmh < 30 ? "breezy" : kmh < 50 ? "windy" : "very windy"; }
  function sunWords(uv) { return uv == null ? "" : uv < 3 ? "gentle" : uv < 6 ? "moderate" : uv < 8 ? "strong" : uv < 11 ? "very strong" : "extreme"; }
  function metres(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ","); }

  /* ---- order of the list: starred places first, then by the chosen order. rows: [{place, day}] ---- */
  function orderRows(rows, mode, stars) {
    const nat = r => PLACES.indexOf(r.place), big = 1e9;
    const key = mode === "warm" ? r => (r.day && r.day.hi != null ? -r.day.hi : big) : mode === "dry" ? r => (r.day ? r.day.rain.score : big) : nat;
    const by = (a, b) => key(a) - key(b) || nat(a) - nat(b), s = stars || [];
    return {starred: rows.filter(r => s.includes(r.place.id)).sort(by), rest: rows.filter(r => !s.includes(r.place.id)).sort(by)};
  }
  const cleanStars = x => Array.isArray(x) ? PLACES.map(p => p.id).filter(id => x.includes(id)) : [];
  const cleanSort = x => x === "warm" || x === "dry" ? x : "ns";

  /* ---- THE MAP. One function, mapXY, puts both the outline and the places on the page, so a dot sits where the
     place truly is. Longitude is scaled by the cosine of 16 degrees, the middle of the country: true enough in shape
     from 8 to 23 degrees north. Everything is first worked out for a map 360 wide and then scaled to the screen. ---- */
  const MAP_REF = 360, MAP_MAX = 460, MAP_COS = Math.cos(16 * Math.PI / 180);
  const MAP_FRAME = {west: 101.93, north: 23.42, south: 8.5, k: 47};       // k: units for one degree of latitude
  function mapXY(lat, lon) { return {x: (lon - MAP_FRAME.west) * MAP_COS * MAP_FRAME.k, y: (MAP_FRAME.north - lat) * MAP_FRAME.k}; }
  const MAP_H = mapXY(MAP_FRAME.south, 0).y;
  /* the places from north to south: the order the keyboard walks the map in */
  const MAP_ORDER = PLACES.slice().sort((a, b) => b.lat - a.lat);
  /* MAP METRICS START. Written by tests/build-map.js from the font files: how wide the map's words are, in ems.
     name: each place's name in the label type; view: the longest line about mountain views; probe: the ten digits
     in a row, bold; then the widest digit, the degree sign and the minus in the number type, bold (7) and semibold (6). */
  const MAP_EM = {name: {"hanoi": 2.905, "sapa": 2.623, "ha-giang": 4.577, "dong-van": 4.843, "ha-long": 6.312, "ninh-binh": 4.621, "phong-nha": 5.388, "hue": 1.917, "da-nang": 4.264, "hoi-an": 3.24, "nha-trang": 5.211, "da-lat": 3.349, "mui-ne": 3.327, "ho-chi-minh-city": 8.171, "mekong-delta": 6.916, "phu-quoc": 4.76, "con-dao": 4.297},
    view: 9.781, probe: 4.256, d7: 0.484, g7: 0.359, m7: 0.331, d6: 0.459, g6: 0.359, m6: 0.325};
  /* MAP METRICS END */

  /* The few words about mountain views that fit on the map. They say what they are about, so that they need no key:
     when views are likely ("Views from 9 AM", "Views 9 AM–3 PM", "Views all day"), or that they are not ("In cloud",
     "Views hidden"). */
  function viewTiny(v) {
    if (!v) return "";
    return v.kind === "all" ? "Views all day" : v.kind === "until" ? "Views until " + hourLabel(v.to) : v.kind === "from" ? "Views from " + hourLabel(v.from)
      : v.kind === "window" ? "Views " + hourLabel(v.from) + "–" + hourLabel(v.to) : v.kind === "none" ? "In cloud" : "Views hidden";
  }
  /* A label's box in CSS pixels, for text `scale` times the usual size. It is sized for the longest thing it may ever
     hold (a low like -10° in its cold mark, the longest views line), so the map does not shift from day to day.
     These numbers are the stylesheet's: .pin, .pin-n, .pin-w, .pin-v. */
  const PIN = {padX: 6, padY: 4, edge: 1, name: 13, nameLine: 1.25, hi: 18, lo: 15, numLine: 1.15, icon: 20, gap: 4, mark: 3, view: 12, viewLine: 1.3, slack: 1.03};
  function pinSize(place, scale) {
    const s = scale || 1, E = MAP_EM, T = PIN;
    const hi = Math.max(2 * E.d7 + E.g7, E.m7 + E.d7 + E.g7) * T.hi, lo = (E.m6 + 2 * E.d6 + E.g6) * T.lo;
    const row = T.icon + T.gap + hi + 2 * T.mark + T.gap + lo + 2 * T.mark;
    const name = (E.name[place.id] || 0) * T.name, words = Math.max(name, place.mountain ? E.view * T.view : 0);
    /* min: the narrowest the label can ever be drawn (its name, or a picture and two short numbers) */
    const least = Math.max(name, T.icon + T.gap + (E.d7 + E.g7) * T.hi + 2 * T.mark + T.gap + (E.d6 + E.g6) * T.lo + 2 * T.mark);
    return {min: Math.floor((2 * T.padX + least) * s + 2 * T.edge), w: Math.ceil((2 * T.padX + Math.max(row, words) * T.slack) * s + 2 * T.edge),
      h: Math.max(44, Math.ceil((2 * T.padY + T.name * T.nameLine + T.hi * T.numLine + (place.mountain ? T.view * T.viewLine : 0)) * s + 2 * T.edge))};
  }

  /* Where each label goes. Places crowd (Da Nang and Hoi An are 9 pixels apart), so each label sits beside its dot in
     free space, the sea or the far side of the land border, tied to the dot by a thin line. The sides to try, best
     first, are chosen by eye for each place; the search below takes the best set in which no label covers another
     label, any dot or another label's line, and none leaves the map. width: the map's width in CSS pixels.
     Gives null when the labels cannot all fit (very big text): the page then shows the list instead. */
  const PIN_SIDES = {"dong-van": "e n w", "ha-giang": "w n e", "sapa": "w s n e", "hanoi": "w e s n", "ha-long": "e n s w", "ninh-binh": "e s w n", "phong-nha": "e w n s", "hue": "w n e s",
    "da-nang": "e n w s", "hoi-an": "s e w n", "nha-trang": "w n s e", "da-lat": "w s n e", "mui-ne": "s e w n", "ho-chi-minh-city": "w s e n", "mekong-delta": "s w n e", "phu-quoc": "n w s e", "con-dao": "e w n s"};
  const boxesTouch = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  function segHitsBox(x1, y1, x2, y2, b, pad) {           // does the line from 1 to 2 pass through the box?
    const l = b.x - pad, r = b.x + b.w + pad, t = b.y - pad, u = b.y + b.h + pad, dx = x2 - x1, dy = y2 - y1;
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, x1 - l], [dx, r - x1], [-dy, y1 - t], [dy, u - y1]]) {
      if (p === 0) { if (q < 0) return false; }
      else { const k = q / p; if (p < 0) { if (k > t1) return false; if (k > t0) t0 = k; } else { if (k < t0) return false; if (k < t1) t1 = k; } }
    }
    return t0 <= t1;
  }
  function segsCross(a, b) {
    const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
    return o(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1) !== o(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2) && o(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1) !== o(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);
  }
  function segNearPoint(s, px, py, d) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / len)) : 0;
    return Math.hypot(s.x1 + t * dx - px, s.y1 + t * dy - py) < d;
  }
  const MAP_PAD = {top: 12, bottom: 10, side: 3}, PIN_GAP = 3, DOT_CLEAR = 6, MAP_TEXT_MAX = 1.7;
  const PIN_GAPS = [9, 16, 26, 38, 54, 74, 98, 126], PIN_SLIDES = [0.5, 0.3, 0.7, 0.1, 0.9, -0.15, 1.15, -0.5, 1.5, -0.9, 1.9];
  /* room: extra pixels of empty sea above and below the country, for labels that find no place beside it */
  function mapTry(W, s, room) {
    const f = W / MAP_REF, top = Math.round(MAP_PAD.top * s + room), H = Math.ceil(top + MAP_H * f + MAP_PAD.bottom * s + room / 2);
    const items = MAP_ORDER.map(place => { const p = mapXY(place.lat, place.lon), z = pinSize(place, s); return {place, x: p.x * f, y: top + p.y * f, w: z.w, h: z.h, min: z.min}; });
    for (const it of items) {
      const sides = (PIN_SIDES[it.place.id] || "e w s n").split(" "), list = [];
      sides.forEach((side, si) => PIN_GAPS.forEach((g, gi) => PIN_SLIDES.forEach(t => {
        const b = side === "e" ? {x: it.x + g, y: it.y - it.h * t} : side === "w" ? {x: it.x - g - it.w, y: it.y - it.h * t}
          : side === "n" ? {x: it.x - it.w * t, y: it.y - g - it.h} : {x: it.x - it.w * t, y: it.y + g};
        b.x = Math.round(b.x); b.y = Math.round(b.y); b.w = it.w; b.h = it.h;
        if (b.x < MAP_PAD.side || b.y < 2 || b.x + b.w > W - MAP_PAD.side || b.y + b.h > H - 2) return;
        if (items.some(o => o.x > b.x - DOT_CLEAR && o.x < b.x + b.w + DOT_CLEAR && o.y > b.y - DOT_CLEAR && o.y < b.y + b.h + DOT_CLEAR)) return;
        /* The label is drawn only as wide as its words, from the end of the box nearer the dot (align), so the line
           must meet the part that is always drawn: it runs from the dot to the nearest point of that part's edge,
           kept off the rounded corners. */
        const align = side === "e" ? "l" : side === "w" ? "r" : it.x - b.x <= b.w / 2 ? "l" : "r";
        const r = Math.min(8, it.min / 2, b.h / 2), l0 = align === "l" ? b.x : b.x + b.w - it.min;
        const ax = Math.round(Math.max(l0 + r, Math.min(l0 + it.min - r, it.x))), ay = Math.round(Math.max(b.y + r, Math.min(b.y + b.h - r, it.y)));
        const line = side === "e" ? {x1: it.x, y1: it.y, x2: b.x, y2: ay} : side === "w" ? {x1: it.x, y1: it.y, x2: b.x + b.w, y2: ay} : side === "n" ? {x1: it.x, y1: it.y, x2: ax, y2: b.y + b.h} : {x1: it.x, y1: it.y, x2: ax, y2: b.y};
        if (items.some(o => o !== it && segNearPoint(line, o.x, o.y, DOT_CLEAR))) return;
        list.push({box: b, line, side, align, cost: si * 10 + gi * 5 + Math.abs(t - 0.5) * 8 + Math.hypot(line.x2 - line.x1, line.y2 - line.y1) / 5});
      })));
      it.options = list.sort((a, b) => a.cost - b.cost);
    }
    /* The search: always settle next the place with the fewest spots left, cheapest spot first, and strike from the
       others every spot that the choice rules out. It keeps the cheapest whole set it finds in a fixed number of steps,
       and looks a while longer when it has found none yet. */
    const agree = (c, o) => !boxesTouch(c.box, o.box, PIN_GAP) && !segHitsBox(c.line.x1, c.line.y1, c.line.x2, c.line.y2, o.box, 1.5) && !segHitsBox(o.line.x1, o.line.y1, o.line.x2, o.line.y2, c.box, 1.5) && !segsCross(c.line, o.line);
    let best = null, bestCost = Infinity, steps = 0;
    const pick = new Array(items.length);
    (function walk(live, cost) {
      if (!live.length) { best = pick.slice(); bestCost = cost; return; }
      let floor = cost, m = 0;
      live.forEach((l, j) => { floor += l.list[0].cost; if (l.list.length < live[m].list.length) m = j; });
      if (floor >= bestCost) return;
      const cur = live[m], rest = live.filter((_, j) => j !== m);
      for (const c of cur.list) {
        if (steps > (best ? 700 : 2000) || floor - cur.list[0].cost + c.cost >= bestCost) return;
        steps += 1;
        const next = [];
        for (const r of rest) { const list = r.list.filter(o => agree(c, o)); if (!list.length) break; next.push({i: r.i, list}); }
        if (next.length < rest.length) continue;
        pick[cur.i] = c; walk(next, cost + c.cost);
      }
    })(items.map((it, i) => ({i, list: it.options})).filter(l => l.list.length), 0);
    if (!best || items.some(it => !it.options.length)) return null;
    return {W, H, top, f, scale: s, room, pins: items.map((it, i) => ({id: it.place.id, place: it.place, x: +it.x.toFixed(1), y: +it.y.toFixed(1), min: it.min, box: best[i].box, side: best[i].side, align: best[i].align,
      line: {x1: +best[i].line.x1.toFixed(1), y1: +best[i].line.y1.toFixed(1), x2: best[i].line.x2, y2: best[i].line.y2}}))};
  }
  /* scale: how big the phone's text is (1 = usual). The labels are tried at that size first, with a little more sea
     above and below if that is what it takes; then smaller, but never under the usual size and never under three
     quarters of the phone's size. When even that does not fit (very big text), null: the page shows the list.
     The answer's `scale` is the size the labels are to be drawn at. hint: {scale, room} from an earlier answer. */
  function mapLayout(width, scale, hint) {
    const W = Math.round(Math.max(280, Math.min(MAP_MAX, width || MAP_REF))), s = Math.max(0.8, scale || 1);
    if (s > MAP_TEXT_MAX) return null;
    const tries = hint && hint.scale <= s && hint.scale >= Math.min(1, s) && hint.scale >= s * 0.75 ? [[+hint.scale, +hint.room || 0]] : [];
    tries.push([s, 0], [s, 36]);
    for (const k of [0.92, 0.85, 0.77]) { const t = Math.max(Math.min(s, 1), Math.round(s * k * 100) / 100); if (t < s && !tries.some(x => x[0] === t)) tries.push([t, 0]); }
    for (const [t, room] of tries) { const L = mapTry(W, t, room); if (L) { L.text = s; return L; } }
    return null;
  }
  /* what a screen reader says for one place on the map */
  function mapSay(place, d, starred) {
    if (!d) return place.name;
    const n = t => { const r = Math.round(t); return r < 0 ? "minus " + (-r) : String(r === 0 ? 0 : r); }, low = s => s.charAt(0).toLowerCase() + s.slice(1);
    return [place.name, d.sky ? low(d.sky.text) : "", d.lo != null ? "low " + n(d.lo) : "", d.hi != null ? "high " + n(d.hi) : "", d.rain.word ? low(rainLine(d.rain)).replace(/ · /g, ", ") : "",
      d.view ? low(d.view.short) : "", d.veryCold ? "very cold night" : d.cold ? "cold night" : "", d.hotFeel ? "feels like " + n(d.feelHi) : "", d.doubt ? "temperatures unsure" : "",
      d.sky || d.hi != null ? "" : "no forecast for this day", starred ? "kept at the top" : ""].filter(Boolean).join(", ");
  }
  /* the map marks a wet day whose picture is dry: light rain, or rain that falls after dark */
  const WET_ICON = {drizzle: 1, rain: 1, storm: 1, snow: 1};
  const mapDrop = d => !!d && d.rain.rank >= 3 && d.rain.rank < 9 && !(d.sky && WET_ICON[d.sky.icon]);
  const cleanView = x => x === "list" ? "list" : "map";

  /* ---- when to look for a newer forecast ---- */
  function autoDue(data, meta, now) {
    const tried = meta && num(meta.tryAt) ? meta.tryAt : 0, failed = !!(meta && meta.failed);
    if (tried > now) return true;                                  // the clock went back: don't wait on it
    if (failed && now - tried < (meta.busy ? 2 * FAIL_GAP : FAIL_GAP)) return false;
    return !data || now - data.at > FRESH || data.at > now;
  }
  function manualDue(data, meta, now) {
    const tried = meta && num(meta.tryAt) ? meta.tryAt : 0;
    return tried > now || now - tried >= (data ? MANUAL_GAP : MANUAL_GAP / 6);
  }
  /* the line under the title. state: {data, now, busy, online, failed} */
  function statusOf(s) {
    const days = liveDays(s.data, s.now);
    if (!s.data || !days.length) {
      if (s.busy) return {kind: "loading", text: "Getting the forecast…", saved: false};
      return {kind: "empty", saved: false, text: s.data ? "The saved forecast is too old to show." : "No forecast yet."};
    }
    const when = whenText(s.data.at, s.now), old = s.now - s.data.at > NOW_MAX;
    if (s.busy) return {kind: "checking", saved: false, text: "Updated " + when + " · looking for a newer one…"};
    if (!s.online) return {kind: "saved", saved: true, text: "Saved forecast from " + when + " · no connection"};
    if (s.failed) return {kind: "saved", saved: true, text: "Saved forecast from " + when + " · couldn’t get a newer one"};
    if (old) return {kind: "saved", saved: true, text: "Saved forecast from " + when};
    return {kind: "fresh", saved: false, text: "Updated " + when};
  }

  /* ---- install help. What to offer: "none", "prompt" (the browser gave us an install prompt, Android Chrome),
     "ios-safari" (tap Share, then Add to Home Screen) or "ios-other" (open in Safari first). ---- */
  function installMode(e) {
    if (!e || e.standalone || e.dismissed) return "none";
    if (e.canPrompt) return "prompt";
    const ua = String(e.ua || "");
    const ios = /iPad|iPhone|iPod/.test(ua) || (e.platform === "MacIntel" && e.touchPoints > 1);
    if (!ios) return "none";
    const safari = /Safari\//.test(ua) && /Version\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|DuckDuckGo|YaBrowser|FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|WhatsApp/.test(ua);
    return safari ? "ios-safari" : "ios-other";
  }

  return {MIN, HOUR, DAY, FRESH, NOW_MAX, MANUAL_GAP, FAIL_GAP, DAYS, LESS_SURE_FROM, PLACES, REGIONS, placeById, API, CURRENT, HOURLY, DAILY, buildUrl,
    vn, dayNumber, addDays, localMinutes, localToMs, clock, hourLabel, clockOfMinutes, shortDay, longDay, pickLabel, dayName, whenText,
    readAnswer, cleanSaved, liveDays, canShowNow, codeKind, skyKind, hourState, isLight, rainOf, mmText, pctText, rainLine, skyOf, hourIcon, nowWords, viewOf,
    dayOf, degrees, windWords, sunWords, metres, orderRows, cleanStars, cleanSort, MAP_REF, MAP_MAX, MAP_FRAME, MAP_H, MAP_ORDER, MAP_EM, MAP_PAD, PIN, PIN_SIDES, mapXY, viewTiny, pinSize, mapLayout, mapSay, mapDrop, cleanView, autoDue, manualDue, statusOf, installMode, COLD, VERY_COLD, HOT_FEEL};
})();
/* ===== PURE LOGIC END ===== */

/* ===== FORECAST KEEPER START =====
   env: {fetch, now, load(key), save(key, value), online(), wait(ms) -> promise, timeout (ms), pause (ms before the one retry)} */
function makeKeeper(env) {
  const KEY = "vnweather:forecast", KEY_META = "vnweather:meta";
  const TIMEOUT = env.timeout || 12000, PAUSE = env.pause == null ? 1500 : env.pause;
  let data = Pure.cleanSaved(env.load(KEY));
  let meta = (m => m && typeof m === "object" ? {tryAt: +m.tryAt || 0, failed: !!m.failed, busy: !!m.busy} : {tryAt: 0, failed: false, busy: false})(env.load(KEY_META));
  let running = null;

  /* one request. Resolves to {json} or {fail: "net" | "busy" | "refused", again: may it be tried once more} */
  async function ask() {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    let timer = null;
    const late = new Promise(done => { timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (e) {} done({fail: "net", again: true}); }, TIMEOUT); });
    const call = (async () => {
      try {
        const res = await env.fetch(Pure.buildUrl(), {signal: ctl ? ctl.signal : undefined, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer"});
        if (!res || !res.ok) {
          const st = res ? res.status : 0;
          return st === 429 ? {fail: "busy", again: false} : st >= 400 && st < 500 ? {fail: "refused", again: false} : {fail: "net", again: true};
        }
        const json = await res.json();           // a gateway's plain-text error lands in the catch below
        return {json};
      } catch (e) { return {fail: "net", again: true}; }
    })();
    const out = await Promise.race([call, late]);
    clearTimeout(timer);
    return out;
  }
  async function run() {
    const t0 = env.now();
    meta = {tryAt: t0, failed: false, busy: false};
    env.save(KEY_META, meta);
    let last = null;
    for (let turn = 0; turn < 2; turn += 1) {
      if (turn) await env.wait(PAUSE);
      const r = await ask();
      if (r.json !== undefined) {
        const read = Pure.readAnswer(r.json, env.now());
        if (read.ok) {                              // only a whole, checked answer replaces the saved forecast
          data = read.data;
          env.save(KEY, data);
          return {status: "new"};
        }
        last = {fail: "bad", again: true};
      } else last = r;
      if (!last.again) break;
    }
    meta = {tryAt: t0, failed: true, busy: last.fail === "busy"};
    env.save(KEY_META, meta);
    return {status: last.fail === "busy" ? "busy" : "failed"};
  }
  /* Look for a newer forecast. manual: the person asked. Never throws.
     Resolves to {status}: "new", "failed", "busy" (the service says too many requests), "offline" or "wait" (too soon). */
  function refresh(manual) {
    if (running) return running;
    const now = env.now();
    if (!(manual ? Pure.manualDue(data, meta, now) : Pure.autoDue(data, meta, now))) return Promise.resolve({status: "wait"});
    if (!env.online()) return Promise.resolve({status: "offline"});
    running = run().catch(() => ({status: "failed"})).then(r => { running = null; return r; });
    return running;
  }
  return {refresh, data: () => data, meta: () => ({...meta}), busy: () => !!running};
}
/* ===== FORECAST KEEPER END ===== */

/* ===== The page ===== */
if (typeof document !== "undefined") (() => {
  const $ = id => document.getElementById(id);
  const P = Pure, NS = "http://www.w3.org/2000/svg";
  const KEY_STARS = "vnweather:stars", KEY_SORT = "vnweather:sort", KEY_INST = "vnweather:install-hidden", KEY_VIEW = "vnweather:view";
  const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const save = (key, val) => { try { val == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} };
  const isOnline = () => { try { return navigator.onLine !== false; } catch (e) { return true; } };
  const media = q => { try { return window.matchMedia(q); } catch (e) { return null; } };
  const now = () => Date.now();

  const keeper = makeKeeper({fetch: (url, opt) => window.fetch(url, opt), now, load, save, online: isOnline, wait: ms => new Promise(r => setTimeout(r, ms))});
  let stars = P.cleanStars(load(KEY_STARS)), sort = P.cleanSort(load(KEY_SORT));
  let mode = P.cleanView(load(KEY_VIEW));   // "map" (the first thing people see) or "list"
  let picked = null;          // the chosen day, as a date; null = the first day there is
  let openId = null;          // the place that is open, or null for the list
  let note = "";              // what the last look-up said, when it needs saying

  /* ---- small builders. Everything from the network goes in as text, never as markup. ---- */
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function svg(box, cls) { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", box); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); if (cls) s.setAttribute("class", cls); return s; }
  function path(parent, cls, d, tf) { const p = document.createElementNS(NS, "path"); p.setAttribute("class", cls); p.setAttribute("d", d); if (tf) p.setAttribute("transform", tf); parent.appendChild(p); return p; }
  const sr = text => el("span", "sr", text);

  /* the weather pictures: flat shapes on a 24 grid. [class, path, transform] */
  const CLOUD = "M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.9 10.1 4.25 4.25 0 0 1 17.5 18.5Z";
  const DISC = "M12 7.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6Z", RAYS = "M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6M4.8 4.8l1.8 1.8M17.4 17.4l1.8 1.8M4.8 19.2l1.8-1.8M17.4 6.6l1.8-1.8";
  const MOON = "M9.73 4.41A7.6 7.6 0 0 0 19.59 15.2A8.4 8.4 0 1 1 9.73 4.41Z", UP = "translate(0 -3.6)";
  const ICONS = {
    sun: [["i-sun", DISC], ["i-ray", RAYS]],
    moon: [["i-moon", MOON]],
    part: [["i-sun", DISC, "translate(6.6 -1.6) scale(.8)"], ["i-ray", RAYS, "translate(6.6 -1.6) scale(.8)"], ["i-cloud", CLOUD, "translate(-2 4.2) scale(.84)"]],
    moonpart: [["i-moon", MOON, "translate(8.6 -1.4) scale(.66)"], ["i-cloud", CLOUD, "translate(-2 4.2) scale(.84)"]],
    cloud: [["i-cloud", CLOUD]],
    fog: [["i-cloud", CLOUD, "translate(2.4 -2.4) scale(.8)"], ["i-line", "M3.4 16.4h17.2M6.4 20.4h11.2"]],
    fogsun: [["i-sun", "M5.6 12.4a6.4 6.4 0 0 1 12.8 0Z"], ["i-ray", "M12 1.6v2.2M4 5.2l1.7 1.6M20 5.2l-1.7 1.6"], ["i-line", "M3.4 16.4h17.2M6.4 20.4h11.2"]],
    drizzle: [["i-cloud", CLOUD, UP], ["i-drop", "M8.4 18.2v1.2M12 20.2v1.2M15.6 18.2v1.2"]],
    rain: [["i-cloud", CLOUD, UP], ["i-drop", "M8.6 17.6l-1.4 4M12.9 17.6l-1.4 4M17.2 17.6l-1.4 4"]],
    snow: [["i-cloud", CLOUD, UP], ["i-drop", "M8.4 18.6h.01M12 21.2h.01M15.6 18.6h.01"]],
    storm: [["i-cloud", CLOUD, UP], ["i-bolt", "M13.4 14.4 8.6 19.6h3.2l-1.2 3.6 5-5.6h-3.2l1.6-3.2Z"]]
  };
  function icon(name, cls) {
    const s = svg("0 0 24 24", "wx" + (cls ? " " + cls : ""));
    for (const part of ICONS[name] || []) path(s, part[0], part[1], part[2]);
    return s;
  }
  const STAR = "M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6-4.4-4.2 6-.8Z";
  function starIcon() { const s = svg("0 0 24 24"); path(s, "star-shape", STAR); return s; }

  /* low and high on one shared scale (0 to 40 degrees), so that a look down the column compares the whole country */
  function tempBar(lo, hi) {
    const s = svg("0 0 56 8", "tbar"), X = t => Math.max(0, Math.min(56, (t + 2) / 42 * 56));
    const r = document.createElementNS(NS, "rect"); r.setAttribute("class", "tb-track"); r.setAttribute("x", "0"); r.setAttribute("y", "2.5"); r.setAttribute("width", "56"); r.setAttribute("height", "3"); r.setAttribute("rx", "1.5"); s.appendChild(r);
    if (lo != null && hi != null) {
      const a = X(Math.min(lo, hi)), b = Math.max(X(Math.max(lo, hi)), a + 8), x = Math.min(a, 48);
      const f = document.createElementNS(NS, "rect"); f.setAttribute("class", "tb-fill"); f.setAttribute("fill", "url(#vwTemp)"); f.setAttribute("x", x.toFixed(1)); f.setAttribute("y", "0"); f.setAttribute("width", (Math.min(b, 56) - x).toFixed(1)); f.setAttribute("height", "8"); f.setAttribute("rx", "4"); s.appendChild(f);
    }
    return s;
  }

  /* ---- what is on the screen ---- */
  function view() {
    const t = now(), data = keeper.data(), days = P.liveDays(data, t), today = P.vn(t).date;
    const day = days.find(d => d.date === picked) || days[0] || null;
    return {t, data, days, today, day};
  }
  function chips(d) {
    const box = el("span", "chips");
    if (d.veryCold) box.appendChild(el("span", "chip cold", "Very cold night"));
    else if (d.cold) box.appendChild(el("span", "chip cold", "Cold night"));
    if (d.hotFeel) box.appendChild(el("span", "chip hot", "Feels like " + P.degrees(d.feelHi)));
    if (d.doubt) box.appendChild(el("span", "chip", "Temperatures unsure"));
    return box.childNodes.length ? box : null;
  }
  function temps(d) {
    const box = el("span", "temps" + (d.doubt ? " doubt" : ""));
    const lo = el("span", "lo" + (d.cold ? " cold" : "")); lo.appendChild(sr("low ")); lo.appendChild(document.createTextNode(P.degrees(d.lo)));
    const hi = el("span", "hi"); hi.appendChild(sr(", high ")); hi.appendChild(document.createTextNode(P.degrees(d.hi)));
    box.appendChild(lo); box.appendChild(tempBar(d.lo, d.hi)); box.appendChild(hi);
    return box;
  }
  function row(place, d) {
    const li = el("li", "row"), open = el("a", "open"), on = stars.includes(place.id);
    open.href = "#" + place.id; open.dataset.place = place.id;
    const ico = el("span", "ico"); if (d.sky) ico.appendChild(icon(d.sky.icon)); open.appendChild(ico);
    const who = el("span", "who"); who.appendChild(el("b", null, place.name));
    if (place.mountain) who.appendChild(el("span", "alt", P.metres(place.height) + " m"));
    open.appendChild(who);
    open.appendChild(temps(d));
    open.appendChild(el("span", "sum", [d.sky ? d.sky.text : "", P.rainLine(d.rain)].filter(Boolean).join(" · ") || "No forecast for this day"));
    if (d.view) open.appendChild(el("span", "view " + (d.view.good ? "good" : "bad"), d.view.short));
    const c = chips(d); if (c) open.appendChild(c);
    const star = el("button", "star"); star.type = "button"; star.dataset.star = place.id;
    star.setAttribute("aria-pressed", on ? "true" : "false"); star.setAttribute("aria-label", "Keep " + place.name + " at the top");
    star.appendChild(starIcon());
    li.appendChild(open); li.appendChild(star);
    return li;
  }
  function group(title, rows) {
    const sec = el("section", "group"), h = el("h2", "group-h", title), ul = el("ul", "rows");
    for (const r of rows) ul.appendChild(row(r.place, r.day));
    sec.appendChild(h); sec.appendChild(ul);
    return sec;
  }
  function dayPicker(box, v) {
    const x = box.scrollLeft;                 // rebuilding the strip must not throw it back to its start
    box.textContent = "";
    for (const d of v.days) {
      const b = el("button", "day" + (d.i >= P.LESS_SURE_FROM ? " unsure" : "")); b.type = "button"; b.dataset.day = d.date;
      b.setAttribute("aria-pressed", v.day && d.date === v.day.date ? "true" : "false");
      const near = P.dayName(d.date, v.today); b.setAttribute("aria-label", (near === "Today" || near === "Tomorrow" ? near + ", " : "") + P.longDay(d.date));
      b.appendChild(el("span", "dow", P.pickLabel(d.date, v.today)));
      b.appendChild(el("span", "dom", String(+d.date.slice(8))));
      box.appendChild(b);
    }
    box.scrollLeft = x;
  }
  function dayLine(v) {
    if (!v.day) return "";
    const name = P.dayName(v.day.date, v.today), long = P.longDay(v.day.date);
    return (name === "Today" || name === "Tomorrow" ? name + ", " + long : long) + (v.day.i >= P.LESS_SURE_FROM ? " · this far ahead is less certain" : "");
  }

  function renderStatus(v) {
    const s = P.statusOf({data: v.data, now: v.t, busy: keeper.busy(), online: isOnline(), failed: keeper.meta().failed});
    const text = s.text + (note && s.kind !== "loading" && s.kind !== "checking" ? " · " + note : "");
    for (const id of ["stat", "pstat"]) {
      const box = $(id); box.classList.toggle("saved", s.saved);
      const t = box.querySelector(".stat-text"); if (t.textContent !== text) t.textContent = text;
      box.querySelector(".stat-mark").hidden = !s.saved;
    }
    $("refresh").classList.toggle("spin", keeper.busy());
    $("refresh").setAttribute("aria-busy", keeper.busy() ? "true" : "false");
    return s;
  }
  /* ---- the map ---- */
  const DROP = "M4 .6C6 3.2 7.4 4.8 7.4 6.6a3.4 3.4 0 0 1-6.8 0C.6 4.8 2 3.2 4 .6Z";
  /* The policy in the page's head forbids style attributes written in markup. Setting a position through the
     element's own style object, as here and only here, is allowed by it: the labels' places are worked out on the phone. */
  function put(e, o) { for (const k in o) e.style[k] = o[k]; }
  const px = n => n + "px";
  /* how big this phone draws text, against the usual size: two hidden words in the map's type are measured */
  function textScale() {
    const wide = id => { try { return $(id).getBoundingClientRect().width || 0; } catch (e) { return 0; } };
    const s = Math.max(wide("probeWord") / (P.MAP_EM.name["ho-chi-minh-city"] * P.PIN.name), wide("probeNum") / (P.MAP_EM.probe * P.PIN.hi));
    return s > 0 ? Math.ceil(s * 20 - 0.4) / 20 : 1;          // in steps of 5%; under 2% over a step is let go
  }
  let plan = {key: "", L: null}, drawn = "";
  function mapPlan() {
    const W = Math.min(P.MAP_MAX, Math.floor($("app").clientWidth || document.documentElement.clientWidth || window.innerWidth || P.MAP_REF)), s = textScale(), key = W + " " + s;
    if (plan.key !== key) plan = {key, L: P.mapLayout(W, s)};
    return plan.L;
  }
  function renderMap(v, L, loading) {
    const box = $("mapBox"), pins = $("pins"), art = $("mapArt"), day = loading ? null : v.day;
    put(box, {width: px(L.W), height: px(L.H)});
    put(pins, {fontSize: (L.scale / L.text).toFixed(4) + "rem"});
    $("map").setAttribute("aria-busy", loading ? "true" : "false");
    pins.classList.toggle("unsure", !!day && day.i >= P.LESS_SURE_FROM);
    /* the art: the country, a line from each dot to its label, and the dots (a star for a starred place) */
    const artKey = plan.key + " " + stars.join(",");
    if (drawn !== artKey) {
      drawn = artKey;
      art.setAttribute("viewBox", "0 0 " + L.W + " " + L.H);
      $("mapLand").setAttribute("transform", "translate(0 " + L.top + ") scale(" + L.f.toFixed(5) + ")");
      const ties = $("mapTies"), dots = $("mapDots"); ties.textContent = ""; dots.textContent = "";
      for (const p of L.pins) {
        const d = "M" + p.line.x1 + " " + p.line.y1 + "L" + p.line.x2 + " " + p.line.y2;
        path(ties, "m-tie-edge", d); path(ties, "m-tie", d);
      }
      for (const p of L.pins) {
        if (stars.includes(p.id)) path(dots, "m-star", STAR, "translate(" + (p.x - 7.5).toFixed(1) + " " + (p.y - 7.7).toFixed(1) + ") scale(.625)");
        else { const c = document.createElementNS(NS, "circle"); c.setAttribute("class", "m-dot"); c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", "3.4"); dots.appendChild(c); }
      }
    }
    /* the labels, north to south: real links, each sized and placed by the plan */
    const frag = document.createDocumentFragment();
    for (const p of L.pins) {
      const place = p.place, on = stars.includes(place.id), d = day ? P.dayOf(v.data, place, day.i) : null;
      const li = el("li", "pin-i " + (p.align === "l" ? "from-left" : "from-right"));
      put(li, {left: px(p.box.x), top: px(p.box.y), width: px(p.box.w), height: px(p.box.h)});
      const a = el(d ? "a" : "span", "pin" + (d ? (on ? " starred" : "") + (d.doubt ? " doubt" : "") : " ghost"));
      put(a, {minWidth: px(p.min)});
      a.appendChild(el("b", "pin-n", place.name));
      if (d) {
        a.href = "#" + place.id; a.dataset.place = place.id; a.setAttribute("aria-label", P.mapSay(place, d, on));
        const row = el("span", "pin-w"), ico = el("span", "pin-ico");
        if (d.sky) ico.appendChild(icon(d.sky.icon));
        if (P.mapDrop(d)) { const drop = svg("0 0 8 10", "pin-drop"); path(drop, "m-drop", DROP); ico.appendChild(drop); }
        row.appendChild(ico);
        row.appendChild(el("span", "pin-hi", P.degrees(d.hi)));
        row.appendChild(el("span", "pin-lo" + (d.cold ? " cold" : ""), P.degrees(d.lo)));
        a.appendChild(row);
        if (d.view) {
          a.appendChild(el("span", "pin-v " + (d.view.good ? "good" : "bad"), P.viewTiny(d.view)));
        }
      } else a.appendChild(el("span", "bone"));            // waiting: the name and a grey bar, nothing that could be taken for weather
      li.appendChild(a); frag.appendChild(li);
    }
    pins.textContent = ""; pins.appendChild(frag);
  }

  /* the first screen: the map or the list for the chosen day, or the names alone while the first forecast is on its way */
  function renderHome(v, s) {
    const list = $("list"), empty = $("empty"), has = !!v.day, loading = s.kind === "loading";
    const L = mode === "map" ? mapPlan() : null, onMap = !!L && (has || loading);
    $("app").classList.toggle("on-map", onMap);
    $("controls").hidden = !has; $("map").hidden = !onMap; list.hidden = onMap || (!has && !loading); empty.hidden = has || loading;
    $("sorts").hidden = onMap; $("views").hidden = mode === "map" && !L; $("mapNote").hidden = !(mode === "map" && !L);
    for (const b of $("views").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.view === mode ? "true" : "false");
    list.setAttribute("aria-busy", loading ? "true" : "false");
    if (has) { dayPicker($("days"), v); $("dayLine").textContent = dayLine(v); }
    if (onMap) { renderMap(v, L, !has); return; }
    if (!has) {
      if (loading) {                                   // names only, with nothing that could be taken for weather
        list.textContent = "";
        const ul = el("ul", "rows waiting");
        for (const p of P.PLACES) { const li = el("li", "row ghost"); li.appendChild(el("b", null, p.name)); li.appendChild(el("span", "bone")); ul.appendChild(li); }
        list.appendChild(ul);
      } else {
        $("emptyTitle").textContent = v.data ? "The saved forecast is too old to show" : isOnline() ? "Couldn’t get the forecast" : "No connection, and no forecast saved yet";
        $("emptyText").textContent = v.data ? "It was fetched " + P.whenText(v.data.at, v.t) + " and every day in it has passed. Connect to the internet and try again."
          : "The forecast comes from the internet the first time. After that the last one is kept on this phone. Connect and try again.";
      }
      return;
    }
    for (const b of $("sorts").querySelectorAll("button")) b.setAttribute("aria-pressed", b.dataset.sort === sort ? "true" : "false");
    const rows = P.PLACES.map(place => ({place, day: P.dayOf(v.data, place, v.day.i)})), o = P.orderRows(rows, sort, stars);
    const frag = document.createDocumentFragment();
    if (o.starred.length) frag.appendChild(group("Starred", o.starred));
    if (sort === "ns") { for (const [key, title] of P.REGIONS) { const part = o.rest.filter(r => r.place.region === key); if (part.length) frag.appendChild(group(title, part)); } }
    else if (o.rest.length) frag.appendChild(group(sort === "warm" ? "Warmest first" : "Driest first", o.rest));
    list.textContent = ""; list.appendChild(frag);
  }

  function fact(dl, label, value, more) {
    if (!value) return;
    const box = el("div", "fact"); box.appendChild(el("dt", null, label));
    const dd = el("dd"); dd.appendChild(el("b", null, value)); if (more) dd.appendChild(el("span", null, more));
    box.appendChild(dd); dl.appendChild(box);
  }
  function renderPlace(v) {
    const place = P.placeById(openId); if (!place) return;
    const on = stars.includes(place.id), ps = $("pstar");
    $("pname").textContent = place.name; $("pvi").textContent = place.vi === place.name ? "" : place.vi;
    $("pnote").textContent = place.note + (place.mountain ? " · " + P.metres(place.height) + " m above the sea" : "");
    ps.setAttribute("aria-pressed", on ? "true" : "false"); ps.setAttribute("aria-label", "Keep " + place.name + " at the top"); ps.dataset.star = place.id;
    const body = $("pbody"), has = !!v.day, nowBox = $("pnow");
    $("pempty").hidden = has; body.hidden = !has; nowBox.hidden = true;
    if (!has) { $("pemptyText").textContent = keeper.busy() ? "Getting the forecast…" : "There is no forecast to show yet. Go back and try again when the phone is online."; return; }
    const p = v.data.places[P.PLACES.indexOf(place)], d = P.dayOf(v.data, place, v.day.i), isToday = v.day.date === v.today;

    /* now: only from a forecast fetched in the last hour and a half */
    const cur = p.cur;
    if (P.canShowNow(v.data, v.t) && cur && cur.temp != null) {
      nowBox.hidden = false;
      $("nowTemp").textContent = P.degrees(cur.temp);
      const look = P.hourIcon({look: P.skyKind(cur.code, cur.low, cur.mid), day: cur.day});
      const pic = $("nowIcon"); pic.textContent = ""; if (look) pic.appendChild(icon(look, "on-field"));
      $("nowSky").textContent = P.nowWords(cur.code, cur.day, cur.low, cur.mid);
      $("nowMore").textContent = [cur.feel != null ? "Feels like " + P.degrees(cur.feel) : "", cur.wind != null ? "wind " + Math.round(cur.wind) + " km/h" : "", cur.hum != null ? "humidity " + Math.round(cur.hum) + "%" : ""].filter(Boolean).join(" · ");
    }
    $("pnone").hidden = !nowBox.hidden;
    $("pnone").textContent = "No reading for right now: this forecast was saved " + P.whenText(v.data.at, v.t) + ".";

    dayPicker($("pdays"), v);
    $("pdayTitle").textContent = dayLine(v).split(" · ")[0];
    $("punsure").hidden = !d.lessSure;
    const pic = $("pdayIcon"); pic.textContent = ""; if (d.sky) pic.appendChild(icon(d.sky.icon));
    $("pdaySky").textContent = d.sky ? d.sky.text : "No sky forecast for this day";
    const pt = $("pdayTemps"); pt.textContent = ""; pt.appendChild(temps(d));
    const dl = $("pfacts"); dl.textContent = "";
    const feelLo = d.feelLo != null && d.lo != null && Math.round(d.feelLo) !== Math.round(d.lo) ? "feels like " + P.degrees(d.feelLo) : "";
    fact(dl, "Coldest", d.lo == null ? "" : P.degrees(d.lo) + (d.veryCold ? ", very cold" : d.cold ? ", cold" : ""), [feelLo, d.coldest != null ? "around " + P.hourLabel(d.coldest) : ""].filter(Boolean).join(" · "));
    fact(dl, "Warmest", d.hi == null ? "" : P.degrees(d.hi), d.feelHi != null && d.hi != null && Math.abs(d.feelHi - d.hi) >= 2 ? "feels like " + P.degrees(d.feelHi) : "");
    fact(dl, "Rain", d.rain.word, [d.rain.showMm ? P.mmText(d.rain.mm) + " in all" : "", d.rain.showPct ? P.pctText(d.rain.pct) : ""].filter(Boolean).join(" · "));
    if (d.view) fact(dl, "Mountain views", d.view.short, d.view.long);
    fact(dl, "Wind", d.wind == null ? "" : "Up to " + Math.round(d.wind) + " km/h", P.windWords(d.wind));
    fact(dl, "Sun", d.rise != null && d.set != null ? P.clockOfMinutes(d.rise) + " to " + P.clockOfMinutes(d.set) : "", d.uv != null ? "midday sun " + P.sunWords(d.uv) : "");
    $("pdoubt").hidden = !d.doubt;
    if (d.doubt) $("pdoubt").textContent = "The forecast here is worked out for a spot at " + P.metres(p.elev) + " m, not the town’s " + P.metres(place.height) + " m, so the temperatures may be off by a few degrees.";

    /* the chosen day hour by hour; hours already gone today are left out */
    const hours = $("phours"), hoursKey = place.id + " " + v.day.date, hoursAt = hours.dataset.shows === hoursKey ? hours.scrollLeft : 0;
    hours.textContent = "";
    const from = isToday ? P.vn(v.t).h : 0;
    for (const x of d.hours) {
      if (x.h < from || (x.temp == null && !x.known)) continue;
      const li = el("li", "hr" + (x.inCloud && place.mountain ? " incloud" : "") + (x.day === 0 ? " night" : ""));
      li.appendChild(el("span", "hr-t", P.hourLabel(x.h)));
      const ic = el("span", "hr-i"), name = P.hourIcon(x); if (name) ic.appendChild(icon(name)); li.appendChild(ic);
      li.appendChild(el("span", "hr-d", P.degrees(x.temp)));
      const wet = x.rain != null && x.rain >= 0.1;
      li.appendChild(el("span", "hr-r" + (wet ? " wet" : ""), wet ? P.mmText(x.rain) : x.pct != null && x.pct >= 30 ? Math.round(x.pct / 5) * 5 + "%" : ""));
      hours.appendChild(li);
    }
    hours.dataset.shows = hoursKey; hours.scrollLeft = hoursAt;      // the same day redrawn keeps its place; another day starts at its start
    $("phoursNone").hidden = hours.childNodes.length > 0;
    $("phoursKey").textContent = "Each hour: temperature, then millimetres of rain, or the chance of rain when it is 30% or more." + (place.mountain ? " Shaded hours: the town is likely in cloud." : "");

    /* the days ahead */
    const ahead = $("pahead"); ahead.textContent = "";
    for (const day of v.days) {
      const dd = P.dayOf(v.data, place, day.i), li = el("li", "ahead" + (day.i === P.LESS_SURE_FROM ? " first-unsure" : ""));
      if (day.i === P.LESS_SURE_FROM) li.appendChild(el("p", "unsure-h", "Less certain from here"));
      const b = el("button", "ahead-b"); b.type = "button"; b.dataset.day = day.date; b.setAttribute("aria-pressed", day.date === v.day.date ? "true" : "false");
      b.appendChild(el("span", "a-day", day.date === v.today ? "Today" : P.shortDay(day.date)));
      const ic = el("span", "ico"); if (dd.sky) ic.appendChild(icon(dd.sky.icon)); b.appendChild(ic);
      b.appendChild(temps(dd));
      b.appendChild(el("span", "sum", [dd.rain.word, dd.view ? dd.view.short : ""].filter(Boolean).join(" · ")));
      li.appendChild(b); ahead.appendChild(li);
    }
  }

  function render() {
    /* rows and day buttons are rebuilt: whichever of them held the keyboard gets it back */
    const act = document.activeElement, host = act && act.closest ? act.closest("#days,#pdays,#pahead,#list,#pins") : null, ds = host ? {day: act.dataset.day, star: act.dataset.star, place: act.dataset.place} : {};
    const v = view(), s = renderStatus(v);
    if (openId) renderPlace(v); else renderHome(v, s);
    if (host && !document.contains(act)) {
      const again = host.querySelector(ds.star ? '[data-star="' + ds.star + '"]' : ds.place ? 'a[data-place="' + ds.place + '"]' : '[data-day="' + ds.day + '"]');
      if (again) again.focus({preventScroll: true});
    }
    document.title = openId && P.placeById(openId) ? P.placeById(openId).name + " weather" : "Vietnam weather";
  }

  /* ---- looking for a newer forecast ---- */
  function lookUp(manual) {
    const job = keeper.refresh(manual);
    render();
    job.then(r => {
      note = !manual ? (r.status === "busy" ? "the weather service is busy" : "")
        : r.status === "wait" ? (keeper.data() ? "just checked, try again in a minute" : "just tried, try again in a moment") : r.status === "busy" ? "the weather service is busy, try again later" : "";
      render();
      if (manual && note) setTimeout(() => { note = ""; render(); }, 6000);
    });
  }
  $("refresh").addEventListener("click", () => lookUp(true));
  $("retry").addEventListener("click", () => lookUp(true));

  /* ---- the list's controls ---- */
  function pickDay(e) {
    const b = e.target.closest("[data-day]"); if (!b) return;
    picked = b.dataset.day; render();
    const again = e.currentTarget.querySelector('[data-day="' + picked + '"]'); if (again) again.focus({preventScroll: true});
  }
  $("days").addEventListener("click", pickDay); $("pdays").addEventListener("click", pickDay); $("pahead").addEventListener("click", pickDay);
  $("sorts").addEventListener("click", e => { const b = e.target.closest("[data-sort]"); if (!b) return; sort = P.cleanSort(b.dataset.sort); save(KEY_SORT, sort); render(); b.focus({preventScroll: true}); });
  function toggleStar(e) {
    const b = e.target.closest("[data-star]"); if (!b) return;
    const id = b.dataset.star;
    stars = P.cleanStars(stars.includes(id) ? stars.filter(x => x !== id) : stars.concat(id)); save(KEY_STARS, stars);
    $("say").textContent = (P.placeById(id) || {}).name + (stars.includes(id) ? " is kept at the top." : " is no longer kept at the top.");
    render();
    const again = openId ? $("pstar") : $("list").querySelector('[data-star="' + id + '"]');
    if (again) again.focus({preventScroll: true});
  }
  function openPlace(e) {
    if (e.target.closest("[data-star]")) { toggleStar(e); return; }
    const a = e.target.closest("a[data-place]"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); go(a.dataset.place);
  }
  $("list").addEventListener("click", openPlace); $("pins").addEventListener("click", openPlace);
  /* map or list: the choice is kept on the phone */
  $("views").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (!b) return; mode = P.cleanView(b.dataset.view); save(KEY_VIEW, mode); render(); b.focus({preventScroll: true}); });
  /* the labels' places depend on the screen's width and on the size of its text: plan again when either changes */
  function replan() { if (openId || mode !== "map") return; const was = plan.key; mapPlan(); if (plan.key !== was) render(); }
  window.addEventListener("resize", replan);
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(replan, () => {}); } catch (e) {}
  $("pstar").addEventListener("click", toggleStar);

  /* ---- one place, the About panel and the phone's Back button. The address after # says what is open:
     nothing (the list), a place's id, or "about" (the panel, over whatever was there). ---- */
  const sheetVeil = $("veil"), sheet = $("sheet");
  let listScroll = 0, lastFocus = null, under = null;
  const hashNow = () => { try { return decodeURIComponent(location.hash.replace(/^#/, "")); } catch (e) { return ""; } };
  function show(route, focus) {
    const about = route === "about", place = about ? under : P.placeById(route) ? route : null;
    const was = openId;
    if (!about) under = place;
    openId = place;
    if (was !== openId && !was) listScroll = window.scrollY || 0;
    $("app").hidden = !!openId; $("place").hidden = !openId;
    sheetVeil.hidden = !about;
    render();
    if (about) { if (focus) sheet.focus(); return; }
    if (was !== openId) {
      if (openId) { window.scrollTo(0, 0); if (focus) $("pname").focus({preventScroll: true}); }
      else { window.scrollTo(0, listScroll); const a = was && ($("map").hidden ? $("list") : $("pins")).querySelector('[data-place="' + was + '"]'); if (focus && a) a.focus({preventScroll: true}); }
    } else if (focus && lastFocus && document.contains(lastFocus)) lastFocus.focus({preventScroll: true});
  }
  /* open something: a new step in the phone's history, so that Back closes it */
  function go(route) {
    lastFocus = document.activeElement;
    try { history.pushState({vnweather: route}, "", "#" + route); } catch (e) { location.hash = route; return; }
    show(route, true);
  }
  /* close what is open: step back when we made the step, otherwise just drop the # part */
  function close() {
    const st = history.state;
    if (st && st.vnweather) { history.back(); return; }
    const to = hashNow() === "about" && under ? "#" + under : location.pathname + location.search;
    try { history.replaceState(null, "", to); } catch (e) {}
    show(hashNow(), true);
  }
  window.addEventListener("popstate", () => show(hashNow(), true));
  window.addEventListener("hashchange", () => { const r = hashNow(); if ((r === "about") !== !sheetVeil.hidden || (r !== "about" && (P.placeById(r) ? r : null) !== openId)) show(r, true); });
  $("pback").addEventListener("click", close);
  $("about").addEventListener("click", () => go("about"));
  $("pabout").addEventListener("click", () => go("about"));
  $("sheetClose").addEventListener("click", close);
  sheetVeil.addEventListener("click", e => { if (e.target === sheetVeil) close(); });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && (!sheetVeil.hidden || openId)) { e.preventDefault(); close(); return; }
    if (e.key === "Tab" && !sheetVeil.hidden) {                  // keep the keyboard inside the panel while it is open
      const f = [...sheet.querySelectorAll("a[href],button:not([disabled])")].filter(x => !x.closest("[hidden]"));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1], at = document.activeElement;
      if (e.shiftKey && (at === first || at === sheet)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---- install help ---- */
  let promptEvent = null, installed = false;
  const nav = window.navigator || {};
  function standalone() {
    const m = q => { const x = media(q); return !!x && x.matches; };
    return installed || nav.standalone === true || m("(display-mode: standalone)") || m("(display-mode: fullscreen)") || m("(display-mode: minimal-ui)");
  }
  function installMode() {
    return P.installMode({standalone: standalone(), dismissed: load(KEY_INST) === 1, canPrompt: !!promptEvent, ua: nav.userAgent, platform: nav.platform, touchPoints: nav.maxTouchPoints});
  }
  function showInstall() {
    const mode = installMode(), none = mode === "none";
    $("getBtn").hidden = none; $("inst").hidden = none;
    if (none) return;
    $("getBtn").setAttribute("aria-label", mode === "prompt" ? "Install this app" : "How to install this app");
    $("instGo").hidden = mode !== "prompt";
    $("instText").textContent = mode === "prompt" ? "Install it as an app. It opens from your home screen and keeps the last forecast for when there is no signal."
      : mode === "ios-safari" ? "Tap Share, then Add to Home Screen."
      : "To install it, open this page in Safari. There, tap Share, then Add to Home Screen.";
  }
  function askInstall() {
    const e = promptEvent;
    if (!e) return;
    promptEvent = null;                       // a prompt can be used once; the browser sends another if it may be asked again
    try { Promise.resolve(e.prompt()).catch(() => {}); } catch (err) {}
    showInstall();
  }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); promptEvent = e; showInstall(); });
  window.addEventListener("appinstalled", () => { installed = true; promptEvent = null; showInstall(); });
  $("getBtn").addEventListener("click", () => {
    if (installMode() === "prompt") { askInstall(); return; }
    go("about");
    try { $("inst").scrollIntoView({block: "nearest"}); } catch (e) {}
  });
  $("instGo").addEventListener("click", askInstall);
  $("instHide").addEventListener("click", () => { save(KEY_INST, 1); showInstall(); sheet.focus(); });
  { const x = media("(display-mode: standalone)"); try { x && x.addEventListener("change", showInstall); } catch (e) {} }

  /* ---- keep times, days and the saved mark right as the clock moves and the phone comes and goes ---- */
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { lookUp(false); freshen(); } });
  window.addEventListener("pageshow", e => { if (e.persisted) lookUp(false); });
  window.addEventListener("online", () => lookUp(false));
  window.addEventListener("offline", render);
  setInterval(() => { if (!document.hidden) render(); }, 60000);

  /* after an update the worker may load this page again with the version in the address (see sw.js): take that
     mark off, and leave the place after # and the history as they are */
  try {
    const q = new URLSearchParams(location.search);
    if (q.has("v")) { q.delete("v"); const rest = q.toString(); history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash); }
  } catch (e) {}

  /* first paint with what the phone already holds, then look for a newer forecast if that one is getting old */
  show(hashNow(), false);
  showInstall();
  lookUp(false);

  /* ---- offline: the service worker keeps the app's own files. A new version is fetched in the background; when it is
     in, the worker itself loads this page again (see sw.js), once, at the same address. Nothing here reloads the
     page or listens for the worker, so the two can't work against each other. ---- */
  let swReg = null, swAsked = 0;
  function freshen() {
    const t = now();
    if (!swReg || t - swAsked < P.HOUR) return;
    swAsked = t;
    try { Promise.resolve(swReg.update()).catch(() => {}); } catch (e) {}
  }
  if ("serviceWorker" in nav && window.isSecureContext) {
    const start = () => { try { nav.serviceWorker.register("sw.js", {scope: "./"}).then(r => { swReg = r; swAsked = now(); }).catch(() => {}); } catch (e) {} };
    if (document.readyState === "complete") start(); else window.addEventListener("load", start);
  }
})();
if (typeof module !== "undefined" && module.exports) module.exports = {Pure, makeKeeper};
