import concurrent.futures
import json
import os
import re
import socket
import sys
import urllib.parse
import urllib.request

socket.setdefaulttimeout(12)
HEADERS = {"User-Agent": "RoyalCricketDraftArena/1.0 (https://github.com/local/royal-cricket)"}

COUNTRIES = [
    {"name": "India", "code": "IND", "flag": "🇮🇳", "wiki_cats": ["Category:India Test cricketers", "Category:India One Day International cricketers", "Category:India Twenty20 International cricketers"]},
    {"name": "Australia", "code": "AUS", "flag": "🇦🇺", "wiki_cats": ["Category:Australia Test cricketers", "Category:Australia One Day International cricketers", "Category:Australia Twenty20 International cricketers"]},
    {"name": "England", "code": "ENG", "flag": "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "wiki_cats": ["Category:England Test cricketers", "Category:England One Day International cricketers", "Category:England Twenty20 International cricketers"]},
    {"name": "South Africa", "code": "SA", "flag": "🇿🇦", "wiki_cats": ["Category:South Africa Test cricketers", "Category:South Africa One Day International cricketers", "Category:South Africa Twenty20 International cricketers"]},
    {"name": "New Zealand", "code": "NZ", "flag": "🇳🇿", "wiki_cats": ["Category:New Zealand Test cricketers", "Category:New Zealand One Day International cricketers", "Category:New Zealand Twenty20 International cricketers"]},
    {"name": "Pakistan", "code": "PAK", "flag": "🇵🇰", "wiki_cats": ["Category:Pakistan Test cricketers", "Category:Pakistan One Day International cricketers", "Category:Pakistan Twenty20 International cricketers"]},
    {"name": "Afghanistan", "code": "AFG", "flag": "🇦🇫", "wiki_cats": ["Category:Afghanistan Test cricketers", "Category:Afghanistan One Day International cricketers", "Category:Afghanistan Twenty20 International cricketers"]},
    {"name": "Sri Lanka", "code": "SL", "flag": "🇱🇰", "wiki_cats": ["Category:Sri Lanka Test cricketers", "Category:Sri Lanka One Day International cricketers", "Category:Sri Lanka Twenty20 International cricketers"]},
    {"name": "West Indies", "code": "WI", "flag": "🌴", "wiki_cats": ["Category:West Indies Test cricketers", "Category:West Indies One Day International cricketers", "Category:West Indies Twenty20 International cricketers"]},
    {"name": "Bangladesh", "code": "BAN", "flag": "🇧🇩", "wiki_cats": ["Category:Bangladesh Test cricketers", "Category:Bangladesh One Day International cricketers", "Category:Bangladesh Twenty20 International cricketers"]},
]


def fetch_json(url: str):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=12) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_category_titles(cat_name: str, limit: int = 160):
    titles = []
    cmcontinue = None
    while len(titles) < limit:
        params = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": cat_name,
            "cmnamespace": "0",
            "cmlimit": "50",
            "format": "json",
        }
        if cmcontinue:
            params["cmcontinue"] = cmcontinue
        url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
        data = fetch_json(url)
        members = data.get("query", {}).get("categorymembers", [])
        for m in members:
            t = m.get("title", "")
            if t and not t.startswith("List of"):
                titles.append(t)
        cmcontinue = data.get("continue", {}).get("cmcontinue")
        if not cmcontinue:
            break
    return titles[:limit]


def clean_wiki_val(val: str) -> str:
    if not val:
        return ""
    val = re.sub(r"<!--.*?-->", "", val, flags=re.S)
    val = re.sub(r"<ref[^>]*>.*?</ref>", "", val, flags=re.S)
    val = re.sub(r"<ref[^>]*/>", "", val)
    val = re.sub(r"\{\{efn\|.*?\}\}", "", val, flags=re.S)
    val = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", val)
    val = re.sub(r"<[^>]+>", " ", val)
    val = val.replace("&nbsp;", " ").replace("–", "-").replace("—", "-")
    return re.sub(r"\s+", " ", val).strip()


def parse_infobox(wikitext: str) -> dict:
    m = re.search(r"\{\{Infobox cricketer(.*?)\n\}\}", wikitext, flags=re.S | re.I)
    if not m:
        return {}
    block = m.group(1)
    fields = {}
    for line in block.splitlines():
        line_stripped = line.strip()
        if line_stripped.startswith("|") and "=" in line_stripped:
            k, v = line_stripped[1:].split("=", 1)
            fields[k.strip().lower()] = v.strip()
    return fields


def parse_int(val: str):
    if not val:
        return None
    s = clean_wiki_val(val).replace(",", "")
    m = re.search(r"-?\d+", s)
    return int(m.group(0)) if m else None


def parse_float(val: str):
    if not val:
        return None
    s = clean_wiki_val(val).replace(",", "")
    m = re.search(r"\d+(?:\.\d+)?", s)
    return float(m.group(0)) if m else None


def parse_birth_date(raw: str):
    if not raw:
        return None
    m = re.search(r"(\d{4})\|(\d{1,2})\|(\d{1,2})", raw)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return f"{y:04d}-{mo:02d}-{d:02d}"
    return None


def classify_category(role_raw: str, bowl_style: str, stats: dict, wikitext_head: str) -> str:
    r = f"{role_raw} {wikitext_head}".lower()
    if "wicket-keeper" in r or "wicketkeeper" in r or "wicket keeper" in r:
        return "WICKETKEEPER"
    if "all-rounder" in role_raw.lower() or "all rounder" in role_raw.lower() or "allrounder" in role_raw.lower():
        return "ALL_ROUNDER"

    total_runs = sum(x for x in [stats.get("testRuns"), stats.get("odiRuns"), stats.get("t20iRuns")] if x is not None)
    total_wkts = sum(x for x in [stats.get("testWickets"), stats.get("odiWickets"), stats.get("t20iWickets")] if x is not None)
    total_matches = sum(x for x in [stats.get("testMatches"), stats.get("odiMatches"), stats.get("t20iMatches")] if x is not None)

    if "all-rounder" in wikitext_head.lower():
        return "ALL_ROUNDER"
    if "bowler" in role_raw.lower() and "batsman" not in role_raw.lower() and "batter" not in role_raw.lower():
        if total_runs >= 1200 and total_wkts >= 50:
            return "ALL_ROUNDER"
        return "BOWLER"
    if ("batsman" in role_raw.lower() or "batter" in role_raw.lower()) and "bowler" not in role_raw.lower():
        if total_wkts >= 45 and total_runs >= 1000:
            return "ALL_ROUNDER"
        return "BATTER"

    if total_wkts >= 35 and total_runs >= 750:
        return "ALL_ROUNDER"
    if total_wkts >= max(12, total_matches * 0.65):
        return "BOWLER"
    if bowl_style and total_wkts >= 18 and total_runs >= 450:
        return "ALL_ROUNDER"
    return "BATTER"


def compute_ratings(category: str, stats: dict):
    test_m = stats.get("testMatches") or 0
    odi_m = stats.get("odiMatches") or 0
    t20_m = stats.get("t20iMatches") or 0
    matches = test_m * 1.4 + odi_m + t20_m * 0.8

    runs = (stats.get("testRuns") or 0) + (stats.get("odiRuns") or 0) + (stats.get("t20iRuns") or 0)
    wkts = (stats.get("testWickets") or 0) + (stats.get("odiWickets") or 0) + (stats.get("t20iWickets") or 0)

    bat_avgs = [a for a in [stats.get("testBatAvg"), stats.get("odiBatAvg"), stats.get("t20iBatAvg")] if a is not None and a > 0]
    best_bat_avg = max(bat_avgs) if bat_avgs else 18.0
    bowl_avgs = [a for a in [stats.get("testBowlAvg"), stats.get("odiBowlAvg"), stats.get("t20iBowlAvg")] if a is not None and a > 0]
    best_bowl_avg = min(bowl_avgs) if bowl_avgs else 42.0

    exp_bonus = min(14.0, matches / 25.0)
    run_score = min(32.0, runs / 480.0)
    bat_avg_score = min(22.0, max(0.0, (best_bat_avg - 15.0) * 0.52))
    bat_rating = int(max(42, min(97, round(42 + run_score * 0.78 + bat_avg_score + exp_bonus * 0.4))))

    wkt_score = min(34.0, wkts / 12.0)
    bowl_avg_score = min(20.0, max(0.0, (38.0 - best_bowl_avg) * 1.1)) if wkts > 10 else 0.0
    bowl_rating = int(max(35, min(97, round(38 + wkt_score * 0.85 + bowl_avg_score + exp_bonus * 0.4))))

    if category == "WICKETKEEPER":
        field_rating = int(max(78, min(96, round(79 + exp_bonus * 1.1))))
        overall = int(round(bat_rating * 0.62 + field_rating * 0.30 + bowl_rating * 0.08))
    elif category == "ALL_ROUNDER":
        field_rating = int(max(70, min(93, round(72 + exp_bonus * 1.1))))
        overall = int(round(bat_rating * 0.44 + bowl_rating * 0.44 + field_rating * 0.12))
    elif category == "BOWLER":
        field_rating = int(max(66, min(90, round(68 + exp_bonus * 1.0))))
        overall = int(round(bowl_rating * 0.78 + bat_rating * 0.12 + field_rating * 0.10))
    else:
        field_rating = int(max(68, min(94, round(70 + exp_bonus * 1.2))))
        overall = int(round(bat_rating * 0.80 + field_rating * 0.12 + bowl_rating * 0.08))

    overall = max(68, min(97, overall))
    return overall, bat_rating, bowl_rating, field_rating


def determine_era(span_text: str, debut_text: str):
    years = re.findall(r"(19\d\d|20\d\d)", f"{span_text} {debut_text}")
    start_year = int(years[0]) if years else 2015
    if start_year < 1980:
        era = "CLASSIC"
    elif start_year <= 2004:
        era = "GOLDEN"
    elif start_year <= 2016:
        era = "MODERN"
    else:
        era = "CONTEMPORARY"
    return era, str(start_year) if years else None


def determine_active_status(span_text: str, wikitext: str) -> str:
    low_span = span_text.lower()
    if "present" in low_span or "2025" in low_span or "2026" in low_span:
        return "ACTIVE"
    if re.search(r"20\d\d\s*[-–]\s*20(0|1|2[0-3])", span_text) or re.search(r"19\d\d\s*[-–]\s*(19\d\d|20[0-2]\d)", span_text):
        return "RETIRED"
    head = wikitext[:1500].lower()
    if "former " in head or "retired" in head:
        return "RETIRED"
    if "active" in low_span:
        return "ACTIVE"
    return "UNKNOWN"


def determine_rarity_and_tag(overall: int, era: str):
    if overall >= 92:
        return "ICONIC", "ICON"
    if overall >= 87:
        return "LEGENDARY", ("CLASSIC ERA" if era == "CLASSIC" else "LEGEND")
    if overall >= 82:
        return "EPIC", "WORLD CLASS"
    if overall >= 76:
        return "RARE", "ELITE"
    return "COMMON", ("CLASSIC ERA" if era == "CLASSIC" else None)


def parse_columns_stats(fields: dict) -> dict:
    col_map = {}
    for idx in range(1, 5):
        col_raw = clean_wiki_val(fields.get(f"column{idx}", ""))
        if not col_raw and idx == 1 and fields.get("matches1"):
            col_raw = "Test"
        low = col_raw.lower()
        if "test" in low:
            col_map["TEST"] = idx
        elif "odi" in low or "one day" in low:
            col_map["ODI"] = idx
        elif "t20i" in low or "twenty20 international" in low:
            col_map["T20I"] = idx

    def extract_col(key_prefix: str):
        idx = col_map.get(key_prefix)
        if not idx:
            return None, None, None, None, None
        m = parse_int(fields.get(f"matches{idx}", ""))
        r = parse_int(fields.get(f"runs{idx}", ""))
        ba = parse_float(fields.get(f"bat_avg{idx}", "") or fields.get(f"bat avg{idx}", ""))
        w = parse_int(fields.get(f"wickets{idx}", ""))
        wa = parse_float(fields.get(f"bowl_avg{idx}", "") or fields.get(f"bowl avg{idx}", ""))
        return m, r, ba, w, wa

    tm, tr, tba, tw, twa = extract_col("TEST")
    om, or_, oba, ow, owa = extract_col("ODI")
    t20m, t20r, t20ba, t20w, t20wa = extract_col("T20I")

    return {
        "testMatches": tm, "testRuns": tr, "testBatAvg": tba, "testWickets": tw, "testBowlAvg": twa,
        "odiMatches": om, "odiRuns": or_, "odiBatAvg": oba, "odiWickets": ow, "odiBowlAvg": owa,
        "t20iMatches": t20m, "t20iRuns": t20r, "t20iBatAvg": t20ba, "t20iWickets": t20w, "t20iBowlAvg": t20wa,
    }


def fetch_pages_batch(titles: list):
    params = {
        "action": "query",
        "prop": "revisions|pageimages|info",
        "rvprop": "content",
        "rvslots": "main",
        "rvsection": "0",
        "piprop": "thumbnail|name",
        "pithumbsize": "500",
        "inprop": "url",
        "format": "json",
        "titles": "|".join(titles),
    }
    url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(params)
    data = fetch_json(url)
    return data.get("query", {}).get("pages", {})


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def process_country(c: dict):
    seen_titles = []
    seen_set = set()
    for cat in reversed(c["wiki_cats"]):
        try:
            for t in get_category_titles(cat, limit=180):
                if t not in seen_set:
                    seen_set.add(t)
                    seen_titles.append(t)
        except Exception as e:
            print(f"Warn {cat}: {e}", file=sys.stderr, flush=True)

    batches = [seen_titles[i:i + 20] for i in range(0, min(len(seen_titles), 280), 20)]
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futs = [ex.submit(fetch_pages_batch, b) for b in batches]
        for fut in concurrent.futures.as_completed(futs):
            try:
                pages = fut.result()
            except Exception as e:
                continue
            for _, page in pages.items():
                title = page.get("title", "")
                if not title or "missing" in page:
                    continue
                revs = page.get("revisions")
                if not revs:
                    continue
                wikitext = revs[0].get("slots", {}).get("main", {}).get("*", "")
                fields = parse_infobox(wikitext)
                if not fields or fields.get("female", "").lower() == "true":
                    continue

                thumb = page.get("thumbnail", {}).get("source")
                page_image_name = page.get("pageimage")
                full_name = re.sub(r"\s*\([^)]*cricketer[^)]*\)", "", title).strip()
                slug = slugify(full_name)

                role_raw = clean_wiki_val(fields.get("role", ""))
                bat_style = clean_wiki_val(fields.get("batting", "")) or None
                bowl_style = clean_wiki_val(fields.get("bowling", "")) or None
                span_raw = clean_wiki_val(fields.get("international_span", "") or fields.get("year1", ""))
                debut_raw = clean_wiki_val(fields.get("testdebutdate", "") or fields.get("odidebutdate", "") or fields.get("t20idebutdate", ""))
                dob = parse_birth_date(fields.get("birth_date", ""))
                stats = parse_columns_stats(fields)

                total_matches = sum(x for x in [stats["testMatches"], stats["odiMatches"], stats["t20iMatches"]] if x is not None)
                if total_matches < 5:
                    continue

                primary_cat = classify_category(role_raw, bowl_style or "", stats, wikitext[:800])
                if not thumb and primary_cat not in ("WICKETKEEPER", "ALL_ROUNDER"):
                    continue

                overall, bat_r, bowl_r, field_r = compute_ratings(primary_cat, stats)
                era, debut_year = determine_era(span_raw, debut_raw)
                active_status = determine_active_status(span_raw, wikitext)
                rarity, special_tag = determine_rarity_and_tag(overall, era)
                strike_rate = parse_float(fields.get("sr", ""))
                economy_rate = parse_float(fields.get("econ", ""))
                attribution = f"Wikimedia Commons (File:{page_image_name})" if page_image_name else None

                results.append({
                    "slug": slug,
                    "fullName": full_name,
                    "country": c["name"],
                    "countryCode": c["code"],
                    "countryFlag": c["flag"],
                    "primaryCategory": primary_cat,
                    "secondaryRole": role_raw or primary_cat.replace("_", " ").title(),
                    "battingStyle": bat_style,
                    "bowlingStyle": bowl_style,
                    "activeStatus": active_status,
                    "cricketEra": era,
                    "dateOfBirth": dob,
                    "internationalDebut": debut_year,
                    "rarity": rarity,
                    "specialTag": special_tag,
                    "image": {
                        "imageUrl": thumb,
                        "imageSource": "Wikimedia Commons / Wikipedia" if thumb else None,
                        "imageAttribution": attribution,
                        "status": "AVAILABLE" if thumb else "UNAVAILABLE",
                    },
                    "stats": {
                        "overallRating": overall,
                        "battingRating": bat_r,
                        "bowlingRating": bowl_r,
                        "fieldingRating": field_r,
                        "strikeRate": strike_rate,
                        "economyRate": economy_rate,
                        "statsSource": page.get("fullurl") or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}",
                        **stats,
                    },
                })
    return results


def main():
    print("Starting fast concurrent international player extraction...", flush=True)
    players_by_slug = {}
    cat_counts = {"BATTER": 0, "ALL_ROUNDER": 0, "BOWLER": 0, "WICKETKEEPER": 0}

    for c in COUNTRIES:
        items = process_country(c)
        added = 0
        for p in items:
            if p["slug"] not in players_by_slug:
                players_by_slug[p["slug"]] = p
                cat_counts[p["primaryCategory"]] += 1
                added += 1
        print(f"{c['name']}: +{added} players | Totals: {cat_counts}", flush=True)

    out_path = os.path.join(os.path.dirname(__file__), "..", "backend", "prisma", "seed-players.json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    players_list = sorted(players_by_slug.values(), key=lambda p: p["stats"]["overallRating"], reverse=True)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(players_list, f, ensure_ascii=False, indent=2)
    print(f"DONE: Saved {len(players_list)} verified international players to {out_path}", flush=True)
    print("Category breakdown:", cat_counts, flush=True)


if __name__ == "__main__":
    main()
