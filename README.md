# YatraMate

YatraMate is a web-based planner for bus journeys in Nepal. It builds candidate routes between locations from community-mapped OpenStreetMap transit data; it is not an authoritative transit feed.

## Live Demo

Visit [YatraMate on GitHub Pages](https://achhamisajan07-beep.github.io/YatraMate/). The source code is available in the [public GitHub repository](https://github.com/achhamisajan07-beep/YatraMate).

## Features

- Search a start and destination in Nepal.
- Find bus journeys, including transfers between nearby mapped stops.
- Show boarding, alighting and transfer instructions, plus mapped stops and route lines when available.
- Search place-name suggestions from GeoNames.
- Keep sample Kathmandu routes on the separate Routes page.

## Technologies

- HTML, CSS and JavaScript
- Leaflet
- OpenStreetMap tiles, Nominatim geocoding and Overpass transit data

## Project Structure

```text
yatramate/
  index.html
  routes.html
  about.html
  .vscode/launch.json
  .vscode/tasks.json
  css/style.css
  js/data.js
  js/nepal-places.js
  js/script.js
  README.md
```

## Transit Search and Data Limits

The Home page geocodes locations with Nominatim only after the user presses **Find my journey**; the local GeoNames suggestions do not make network requests. Repeated geocoding and route queries use a browser-tab session cache: geocoding results are cached for 24 hours, route results for 30 minutes, and route geometry for 24 hours. Cache expiration applies both to browser storage and to values held in memory. Uncached geocoding requests are spaced by at least 1.1 seconds. Common curated Kathmandu places use their bundled approximate coordinates. Transit lookup uses the VK Maps public Overpass instance, with Private.coffee as a fallback, and searches `route=bus` relations serving stops within 1.2 km of the start and destination, plus routes connected by shared stops or stops within 200 m of those routes. The planner follows each relation's recorded stop order, allows transfers between stops within 200 m, and considers at most three transfers and 12,000 search states. It allows up to 24 seconds per endpoint within a 35-second total deadline, starting with the last successful endpoint when available, and shows at most three candidate journeys with the fewest transfers. HTTP, content-type, malformed-response, and Overpass query errors trigger endpoint failover instead of being presented as an empty result. If transit endpoints are unavailable, the Home page offers a retry without presenting sample routes as live data. Journey instructions appear as soon as stop data arrives; optional route geometry is requested only when the map is opened. The map is an optional, collapsed overview; boarding and transfer instructions are the primary result.

When OSM does not provide a continuous street geometry for a bus leg, the map shows a dashed approximate line connecting its mapped stops. This is not a street-by-street route. Only journeys represented by connected OSM route relations can be returned. No result means no journey was found within the current query, walking, transfer and search-state limits; it does not prove that no bus service exists. Walking distances are straight-line estimates, not walking directions. OSM routes may be incomplete, outdated or incorrectly ordered, and OSM generally does not provide authoritative fares or timetables, so YatraMate does not invent these values. Verify route availability locally before travelling.

The Overpass and Nominatim public services are best-effort and subject to their own usage policies and availability. The app tries the VK Maps Overpass instance first and retains the last successful endpoint for subsequent searches. Leaflet loads from jsDelivr as a fallback if the primary unpkg CDN is unavailable. This browser-only implementation is suitable for a low-volume demonstration, not a high-traffic production backend. A public deployment should use an appropriately licensed transit feed or a service with controlled caching and rate limiting. Do not add Nominatim autocomplete.

The Routes page remains a separate educational dataset of sample Kathmandu Valley services. Its fares and distances are estimates; it does not provide travel-time estimates. These samples are not used in Home-page OSM results.

## Place Name Data

The place suggestions include 89,688 GeoNames records for Nepal's named populated places and administrative divisions. Source: [GeoNames Nepal download](https://download.geonames.org/export/dump/NP.zip), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). GeoNames data is provided as-is and may be incomplete or out of date. A place suggestion does not imply bus service is mapped there.

## Map

Leaflet displays OpenStreetMap tiles and attribution. An internet connection is required. OSM's public tile service is best-effort and intended for normal, light use; tile requests send the site's origin as the HTTP referrer. No Google Maps API key or billing account is used.

## How to Run

1. Open the project folder in VS Code and press **F5**.
2. If prompted, choose **YatraMate: Chrome (F5)**. The VS Code launch configuration runs the **Serve YatraMate** task, which starts a local HTTP server, then opens the site in Chrome.
3. Python 3 and an internet connection are required for this launch configuration and the map. Do not open `index.html` as a `file://` URL.

To start the same server manually, run `python -m http.server 8000 --bind 127.0.0.1` from the project folder, then open `http://127.0.0.1:8000/index.html`.

## How to Use

1. Enter a start and destination, optionally choosing GeoNames suggestions.
2. Press **Find my journey** to geocode the two locations and search OSM transit data.
3. Review each suggested bus leg, including boarding, alighting and transfer stops. Use **Show this journey on the map** to focus on an option.
4. Browse the separate Routes page for sample Kathmandu services and their clearly labelled estimates.

## Sample Estimate Formula

For each segment, the Routes page multiplies the straight-line distance between approximate stop coordinates by 1.3, then sums those distances for the sample route. It estimates the fare as the vehicle's sample base fare plus its sample per-kilometre rate multiplied by that distance, rounded to the nearest NPR. These figures are illustrative, not actual road distances, fares or schedules.

## Author

Student Name: Sajan Achhami  
Course: BScSE  
Semester: L4 SEM1  
University Roll No: 2625783
