var map = null;
var markersList = [];
var routeLines = [];
var currentJourneys = [];
var currentSearchPlaces = null;
var currentSearchLimitReached = false;
var currentSearchId = 0;
var activeJourneyIndex = 0;
var allPlaceNames = [];
var geocodeCache = {};
var osmRouteCache = {};
var osmGeometryCache = {};
var lastNominatimRequestAt = 0;
var searchInProgress = false;
var maxAccessWalkMeters = 1200;
var maxTransferWalkMeters = 200;
var maxBusTransfers = 3;
var maxJourneyResults = 3;
var maxRouteSearchStates = 12000;
var lastSuccessfulOverpassEndpoint = null;
var overpassEndpoints = [
  "https://maps.vk.com/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter"
];

function startPage() {
  var startInput = document.getElementById("startInput");
  var searchBtn = document.getElementById("searchBtn");
  var swapBtn = document.getElementById("swapBtn");
  var routeList = document.getElementById("routeList");
  var searchBox = document.getElementById("searchBox");
  var mapArea = document.getElementById("map");
  var mapDisclosure = document.getElementById("mapDisclosure");

  if (startInput !== null) {
    allPlaceNames = getAllPlaces();
    loadPlaces();
    startInput.addEventListener("input", loadPlaces);
    var endInput = document.getElementById("endInput");
    if (endInput !== null) {
      endInput.addEventListener("input", loadPlaces);
      endInput.addEventListener("keydown", handleSearchKeydown);
    }
    startInput.addEventListener("keydown", handleSearchKeydown);
    if (searchBtn !== null) {
      searchBtn.addEventListener("click", searchRoutes);
    }
    if (swapBtn !== null) {
      swapBtn.addEventListener("click", swapPlaces);
    }
  }

  if (routeList !== null) {
    showAllRoutes();
    if (searchBox !== null) {
      searchBox.addEventListener("input", filterRoutes);
    }
  }

  if (mapArea !== null) {
    if (mapDisclosure !== null) {
      mapDisclosure.addEventListener("toggle", function () {
        if (mapDisclosure.open) {
          openMapPanel();
        }
      });
    }
  }
}

window.onload = startPage;

function initMap() {
  var mapArea = document.getElementById("map");
  if (mapArea !== null) {
    if (typeof L === "undefined") {
      mapArea.textContent = "Map unavailable. Check your internet connection. Route results still work below.";
      return;
    }

    try {
      mapArea.innerHTML = "";
      map = L.map(mapArea).setView([27.7000, 85.3240], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        referrerPolicy: "strict-origin-when-cross-origin",
        attribution: "&copy; <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors"
      }).addTo(map);
    } catch (error) {
      console.error("Could not initialize the map:", error);
      map = null;
      mapArea.textContent = "Map unavailable. Check your internet connection. Route results still work below.";
    }
  }
}

function openMapPanel() {
  var mapDisclosure = document.getElementById("mapDisclosure");
  if (mapDisclosure !== null && !mapDisclosure.open) {
    mapDisclosure.open = true;
    return;
  }

  var mapArea = document.getElementById("map");
  if (map === null && mapArea !== null) {
    mapArea.textContent = "Map is loading... If it never appears, check your internet connection.";
    initMap();
  }
  if (map === null) {
    return;
  }

  window.setTimeout(function () {
    if (map === null) {
      return;
    }
    map.invalidateSize();
    if (currentSearchPlaces !== null) {
      var journey = currentJourneys[activeJourneyIndex];
      if (journey !== undefined) {
        showOsmJourneyOnMap(journey, currentSearchPlaces.origin, currentSearchPlaces.destination);
        var needsGeometry = false;
        var legIndex = 0;
        for (legIndex = 0; legIndex < journey.legs.length; legIndex = legIndex + 1) {
          if (journey.legs[legIndex].geometryStatus === "idle" ||
            journey.legs[legIndex].geometryStatus === "unavailable") {
            needsGeometry = true;
            break;
          }
        }
        if (needsGeometry) {
          loadOsmRouteGeometry(currentSearchId, journey, currentSearchPlaces.origin, currentSearchPlaces.destination);
        }
      } else {
        showSearchLocationsOnMap(currentSearchPlaces.origin, currentSearchPlaces.destination);
      }
    }
  }, 100);
}

function getPlace(name) {
  var i = 0;
  for (i = 0; i < places.length; i = i + 1) {
    if (places[i].name === name) {
      return places[i];
    }
  }
  return null;
}

function getAllPlaces() {
  var names = [];
  var i = 0;
  for (i = 0; i < nepalPlaces.length; i = i + 1) {
    names.push(nepalPlaces[i][1]);
  }
  for (i = 0; i < places.length; i = i + 1) {
    if (names.indexOf(places[i].name) === -1) {
      names.push(places[i].name);
    }
  }
  names.sort();
  return names;
}

// This function safely escapes place names before they are added to HTML.
function escapeHtml(text) {
  var safeText = "";
  var i = 0;
  for (i = 0; i < text.length; i = i + 1) {
    var character = text[i];
    if (character === "&") {
      safeText = safeText + "&amp;";
    } else if (character === "<") {
      safeText = safeText + "&lt;";
    } else if (character === ">") {
      safeText = safeText + "&gt;";
    } else if (character === "\"") {
      safeText = safeText + "&quot;";
    } else if (character === "'") {
      safeText = safeText + "&#39;";
    } else {
      safeText = safeText + character;
    }
  }
  return safeText;
}

// This function adds relevant suggestions while keeping the list quick to use.
function loadPlaces(event) {
  var placesList = document.getElementById("placesList");
  if (placesList !== null) {
    var html = "";
    var query = "";
    var prefixMatches = [];
    var otherMatches = [];
    var i = 0;
    if (event !== undefined && event !== null && event.target !== null) {
      query = event.target.value.trim().toLowerCase();
    }

    if (query === "") {
      for (i = 0; i < places.length; i = i + 1) {
        html = html + "<option value=\"" + escapeHtml(places[i].name) + "\">";
      }
    } else {
      for (i = 0; i < allPlaceNames.length; i = i + 1) {
        var placeName = allPlaceNames[i];
        var matchIndex = placeName.toLowerCase().indexOf(query);
        if (matchIndex === 0 && prefixMatches.length < 50) {
          prefixMatches.push(placeName);
        } else if (matchIndex > 0 && otherMatches.length < 50) {
          otherMatches.push(placeName);
        }
      }
      var suggestions = prefixMatches.concat(otherMatches).slice(0, 50);
      for (i = 0; i < suggestions.length; i = i + 1) {
        html = html + "<option value=\"" + escapeHtml(suggestions[i]) + "\">";
      }
    }
    placesList.innerHTML = html;
  }
}

function handleSearchKeydown(event) {
  if (event.key === "Enter") {
    searchRoutes();
  }
}

function swapPlaces() {
  var startInput = document.getElementById("startInput");
  var endInput = document.getElementById("endInput");
  if (startInput !== null && endInput !== null) {
    var oldStart = startInput.value;
    startInput.value = endInput.value;
    endInput.value = oldStart;
  }
}

function toRadians(degrees) {
  return degrees * Math.PI / 180;
}

// This formula measures the distance between two latitude/longitude points on a sphere. Roads are curvy, so we multiply by 1.3.
function getDistanceKm(nameA, nameB) {
  var placeA = getPlace(nameA);
  var placeB = getPlace(nameB);
  if (placeA === null || placeB === null) {
    return 0;
  }

  var earthRadius = 6371;
  var latDifference = toRadians(placeB.lat - placeA.lat);
  var lngDifference = toRadians(placeB.lng - placeA.lng);
  var latA = toRadians(placeA.lat);
  var latB = toRadians(placeB.lat);
  var sinLat = Math.sin(latDifference / 2);
  var sinLng = Math.sin(lngDifference / 2);
  var a = sinLat * sinLat + Math.cos(latA) * Math.cos(latB) * sinLng * sinLng;
  var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  var distance = earthRadius * c;
  return distance * roadFactor;
}

function getTripDistanceKm(route, startIndex, endIndex) {
  var total = 0;
  var i = 0;
  for (i = startIndex; i < endIndex; i = i + 1) {
    total = total + getDistanceKm(route.stops[i], route.stops[i + 1]);
  }
  return total;
}

// The fare formula adds a base fare to the distance rate for the vehicle type.
function getTripFare(route, distanceKm) {
  var info = vehicleInfo[route.vehicleType];
  var fare = info.baseFare + info.perKm * distanceKm;
  fare = Math.round(fare);
  if (fare < info.baseFare) {
    fare = info.baseFare;
  }
  return fare;
}

function getCachedValue(cache, key, storagePrefix, maxAge) {
  if (Object.prototype.hasOwnProperty.call(cache, key)) {
    var memoryEntry = cache[key];
    if (memoryEntry !== null && typeof memoryEntry === "object" &&
      Date.now() - memoryEntry.cachedAt <= maxAge) {
      return memoryEntry.value;
    }
    delete cache[key];
  }
  try {
    var stored = sessionStorage.getItem(storagePrefix + encodeURIComponent(key));
    if (stored !== null) {
      var entry = JSON.parse(stored);
      if (Date.now() - entry.cachedAt <= maxAge) {
        cache[key] = entry.value;
        return entry.value;
      }
      sessionStorage.removeItem(storagePrefix + encodeURIComponent(key));
    }
  } catch (error) {
    console.warn("Could not read the session cache:", error);
  }
  return undefined;
}

function setCachedValue(cache, key, value, storagePrefix) {
  var entry = {
    cachedAt: Date.now(),
    value: value
  };
  cache[key] = entry;
  try {
    sessionStorage.setItem(storagePrefix + encodeURIComponent(key), JSON.stringify(entry));
  } catch (error) {
    console.warn("Could not write the session cache:", error);
  }
}

function getKnownPlace(name) {
  var cleanName = name.trim().toLowerCase();
  var i = 0;
  for (i = 0; i < places.length; i = i + 1) {
    if (places[i].name.toLowerCase() === cleanName) {
      return places[i];
    }
  }
  return null;
}

function getGeocodedPlace(query) {
  var normalizedQuery = query.trim().replace(/\s+/g, " ");
  var cacheKey = normalizedQuery.toLowerCase();
  var cachedPlace = getCachedValue(geocodeCache, cacheKey, "yatramate:geocode:", 86400000);
  if (cachedPlace !== undefined) {
    if (cachedPlace === null) {
      return Promise.resolve(null);
    }
    return Promise.resolve({
      query: normalizedQuery,
      displayName: cachedPlace.displayName,
      lat: cachedPlace.lat,
      lng: cachedPlace.lng
    });
  }

  var knownPlace = getKnownPlace(normalizedQuery);
  if (knownPlace !== null) {
    var knownResult = {
      query: normalizedQuery,
      displayName: normalizedQuery,
      lat: knownPlace.lat,
      lng: knownPlace.lng
    };
    setCachedValue(geocodeCache, cacheKey, knownResult, "yatramate:geocode:");
    return Promise.resolve(knownResult);
  }

  return (async function () {
    var waitTime = 1100 - (Date.now() - lastNominatimRequestAt);
    if (waitTime > 0) {
      await new Promise(function (resolve) {
        setTimeout(resolve, waitTime);
      });
    }

    lastNominatimRequestAt = Date.now();
    var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=np&limit=1&q=" + encodeURIComponent(normalizedQuery);
    var controller = new AbortController();
    var timeout = setTimeout(function () {
      controller.abort();
    }, 5000);
    var response;
    try {
      response = await fetch(url, {
        signal: controller.signal,
        referrerPolicy: "strict-origin-when-cross-origin",
        headers: { Accept: "application/json" }
      });
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("nominatim-timeout");
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }

    if (response.status === 429) {
      throw new Error("nominatim-rate-limit");
    }
    if (!response.ok) {
      throw new Error("nominatim-unavailable");
    }

    var results = await response.json();
    if (!Array.isArray(results) || results.length === 0) {
      setCachedValue(geocodeCache, cacheKey, null, "yatramate:geocode:");
      return null;
    }

    var latitude = Number(results[0].lat);
    var longitude = Number(results[0].lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new Error("nominatim-invalid-result");
    }

    var place = {
      query: normalizedQuery,
      displayName: results[0].display_name || normalizedQuery,
      lat: latitude,
      lng: longitude
    };
    setCachedValue(geocodeCache, cacheKey, place, "yatramate:geocode:");
    return place;
  }());
}

function getOverpassQuery(origin, destination) {
  var originLat = origin.lat.toFixed(6);
  var originLng = origin.lng.toFixed(6);
  var destinationLat = destination.lat.toFixed(6);
  var destinationLng = destination.lng.toFixed(6);
  return "[out:json][timeout:20];\n" +
    "node(around:1200," + originLat + "," + originLng + ")[\"highway\"=\"bus_stop\"]->.originBus;\n" +
    "node(around:1200," + originLat + "," + originLng + ")[\"public_transport\"=\"platform\"]->.originPlatform;\n" +
    "node(around:1200," + originLat + "," + originLng + ")[\"public_transport\"=\"stop_position\"]->.originPosition;\n" +
    "node(around:1200," + originLat + "," + originLng + ")[\"amenity\"=\"bus_station\"]->.originStation;\n" +
    "(.originBus;.originPlatform;.originPosition;.originStation;)->.originStops;\n" +
    "node(around:1200," + destinationLat + "," + destinationLng + ")[\"highway\"=\"bus_stop\"]->.destinationBus;\n" +
    "node(around:1200," + destinationLat + "," + destinationLng + ")[\"public_transport\"=\"platform\"]->.destinationPlatform;\n" +
    "node(around:1200," + destinationLat + "," + destinationLng + ")[\"public_transport\"=\"stop_position\"]->.destinationPosition;\n" +
    "node(around:1200," + destinationLat + "," + destinationLng + ")[\"amenity\"=\"bus_station\"]->.destinationStation;\n" +
    "(.destinationBus;.destinationPlatform;.destinationPosition;.destinationStation;)->.destinationStops;\n" +
    "rel(bn.originStops)[\"route\"=\"bus\"]->.originRoutes;\n" +
    "rel(bn.destinationStops)[\"route\"=\"bus\"]->.destinationRoutes;\n" +
    "node(r.originRoutes)[\"highway\"=\"bus_stop\"]->.originRouteBus;\n" +
    "node(r.originRoutes)[\"public_transport\"=\"platform\"]->.originRoutePlatform;\n" +
    "node(r.originRoutes)[\"public_transport\"=\"stop_position\"]->.originRoutePosition;\n" +
    "node(r.originRoutes)[\"amenity\"=\"bus_station\"]->.originRouteStation;\n" +
    "(.originRouteBus;.originRoutePlatform;.originRoutePosition;.originRouteStation;)->.originRouteStops;\n" +
    "node(around.originRouteStops:200)->.nearOriginRouteNodes;\n" +
    "rel(bn.nearOriginRouteNodes)[\"route\"=\"bus\"]->.nearOriginRoutes;\n" +
    "node(r.destinationRoutes)[\"highway\"=\"bus_stop\"]->.destinationRouteBus;\n" +
    "node(r.destinationRoutes)[\"public_transport\"=\"platform\"]->.destinationRoutePlatform;\n" +
    "node(r.destinationRoutes)[\"public_transport\"=\"stop_position\"]->.destinationRoutePosition;\n" +
    "node(r.destinationRoutes)[\"amenity\"=\"bus_station\"]->.destinationRouteStation;\n" +
    "(.destinationRouteBus;.destinationRoutePlatform;.destinationRoutePosition;.destinationRouteStation;)->.destinationRouteStops;\n" +
    "node(around.destinationRouteStops:200)->.nearDestinationRouteNodes;\n" +
    "rel(bn.nearDestinationRouteNodes)[\"route\"=\"bus\"]->.nearDestinationRoutes;\n" +
    "rel(bn.originRouteStops)[\"route\"=\"bus\"]->.originTransfers;\n" +
    "rel(bn.destinationRouteStops)[\"route\"=\"bus\"]->.destinationTransfers;\n" +
    "(.originRoutes;.destinationRoutes;.nearOriginRoutes;.nearDestinationRoutes;.originTransfers;.destinationTransfers;)->.allRoutes;\n" +
    "node(r.allRoutes)[\"highway\"=\"bus_stop\"]->.routeBusStops;\n" +
    "node(r.allRoutes)[\"public_transport\"=\"platform\"]->.routePlatforms;\n" +
    "node(r.allRoutes)[\"public_transport\"=\"stop_position\"]->.routePositions;\n" +
    "node(r.allRoutes)[\"amenity\"=\"bus_station\"]->.routeStations;\n" +
    "(.routeBusStops;.routePlatforms;.routePositions;.routeStations;.originStops;.destinationStops;)->.allStops;\n" +
    ".allRoutes out body;\n" +
    ".allStops out body;";
}

async function fetchOverpassData(query) {
  var deadline = Date.now() + 35000;
  var lastError = null;
  var endpointIndex = 0;
  var endpointOrder = overpassEndpoints.slice();
  var preferredIndex = endpointOrder.indexOf(lastSuccessfulOverpassEndpoint);
  if (preferredIndex > 0) {
    endpointOrder.splice(preferredIndex, 1);
    endpointOrder.unshift(lastSuccessfulOverpassEndpoint);
  }
  for (endpointIndex = 0; endpointIndex < endpointOrder.length; endpointIndex = endpointIndex + 1) {
    var remaining = deadline - Date.now();
    if (remaining <= 0) {
      break;
    }
    var controller = new AbortController();
    var requestTimeout = Math.min(24000, remaining);
    var timeout = setTimeout(function () {
      controller.abort();
    }, requestTimeout);
    try {
      var endpoint = endpointOrder[endpointIndex];
      var response = await fetch(endpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
        },
        body: "data=" + encodeURIComponent(query)
      });
      if (!response.ok) {
        throw new Error("overpass-http-" + response.status);
      }
      var contentType = response.headers.get("content-type") || "";
      if (contentType.toLowerCase().indexOf("json") === -1) {
        throw new Error("overpass-invalid-content");
      }
      var data = await response.json();
      if (data === null || !Array.isArray(data.elements)) {
        throw new Error("overpass-invalid-response");
      }
      if (typeof data.remark === "string" && data.remark !== "") {
        throw new Error("overpass-query-error");
      }
      lastSuccessfulOverpassEndpoint = endpoint;
      return data;
    } catch (error) {
      lastError = error;
      console.warn("Overpass endpoint failed:", endpointOrder[endpointIndex], error);
    } finally {
      clearTimeout(timeout);
    }

    if (endpointIndex < endpointOrder.length - 1 && Date.now() < deadline) {
      await new Promise(function (resolve) {
        setTimeout(resolve, 150);
      });
    }
  }
  if ((lastError !== null && lastError.name === "AbortError") || Date.now() >= deadline) {
    throw new Error("overpass-timeout");
  }
  throw new Error("overpass-unavailable");
}

function showTransitRetryError(errorElement) {
  errorElement.textContent = "Transit data services are temporarily unavailable. Retry the search in a moment.";
  var retryButton = document.createElement("button");
  retryButton.type = "button";
  retryButton.className = "retry-button";
  retryButton.textContent = "Retry journey search";
  retryButton.addEventListener("click", function () {
    retryButton.disabled = true;
    searchRoutes();
  });
  errorElement.appendChild(retryButton);
}

async function getOsmTransitData(origin, destination) {
  var cacheKey = [origin.lat.toFixed(5), origin.lng.toFixed(5), destination.lat.toFixed(5), destination.lng.toFixed(5)].join(":");
  var cachedData = getCachedValue(osmRouteCache, cacheKey, "yatramate:routes:", 1800000);
  if (cachedData !== undefined) {
    return cachedData;
  }

  var data = await fetchOverpassData(getOverpassQuery(origin, destination));
  setCachedValue(osmRouteCache, cacheKey, data, "yatramate:routes:");
  return data;
}

async function getOsmRouteGeometry(legs) {
  var routeIds = [];
  var i = 0;
  for (i = 0; i < legs.length; i = i + 1) {
    var routeId = legs[i].relation.id;
    if (routeIds.indexOf(routeId) === -1) {
      routeIds.push(routeId);
    }
  }
  routeIds.sort(function (a, b) {
    return a - b;
  });
  if (routeIds.length === 0) {
    return { elements: [] };
  }
  var cacheKey = routeIds.join(",");
  var cachedGeometry = getCachedValue(osmGeometryCache, cacheKey, "yatramate:geometry:", 86400000);
  if (cachedGeometry !== undefined) {
    return cachedGeometry;
  }

  var query = "[out:json][timeout:20];\n" +
    "rel(id:" + cacheKey + ")->.selectedRoutes;\n" +
    "way(r.selectedRoutes)->.routeWays;\n" +
    ".routeWays out geom;";
  var data = await fetchOverpassData(query);
  setCachedValue(osmGeometryCache, cacheKey, data, "yatramate:geometry:");
  return data;
}

function distanceMeters(pointA, pointB) {
  var latitudeDifference = toRadians(pointB.lat - pointA.lat);
  var longitudeDifference = toRadians(pointB.lng - pointA.lng);
  var latitudeA = toRadians(pointA.lat);
  var latitudeB = toRadians(pointB.lat);
  var sinLatitude = Math.sin(latitudeDifference / 2);
  var sinLongitude = Math.sin(longitudeDifference / 2);
  var value = sinLatitude * sinLatitude + Math.cos(latitudeA) * Math.cos(latitudeB) * sinLongitude * sinLongitude;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function isOsmStop(tags) {
  return tags !== undefined && (
    tags.highway === "bus_stop" ||
    tags.public_transport === "platform" ||
    tags.public_transport === "stop_position" ||
    tags.amenity === "bus_station"
  );
}

function getOsmStopName(node) {
  if (node.tags.name !== undefined && node.tags.name !== "") {
    return node.tags.name;
  }
  if (node.tags.ref !== undefined && node.tags.ref !== "") {
    return node.tags.ref;
  }
  return "Unlabelled stop (OSM node " + node.id + ")";
}

function getRouteGeometry(relation, startMemberIndex, endMemberIndex, ways, startStop, endStop) {
  var points = [];
  var step = startMemberIndex <= endMemberIndex ? 1 : -1;
  var i = 0;
  for (i = startMemberIndex; step === 1 ? i <= endMemberIndex : i >= endMemberIndex; i = i + step) {
    var member = relation.members[i];
    if (member.type !== "way" || ways[member.ref] === undefined || !Array.isArray(ways[member.ref].geometry)) {
      continue;
    }

    var geometry = [];
    var pointIndex = 0;
    for (pointIndex = 0; pointIndex < ways[member.ref].geometry.length; pointIndex = pointIndex + 1) {
      var sourcePoint = ways[member.ref].geometry[pointIndex];
      if (Number.isFinite(Number(sourcePoint.lat)) && Number.isFinite(Number(sourcePoint.lon))) {
        geometry.push({ lat: Number(sourcePoint.lat), lng: Number(sourcePoint.lon) });
      }
    }
    if (geometry.length < 2) {
      continue;
    }
    var shouldReverse = (member.role === "forward" && step === -1) ||
      (member.role === "backward" && step === 1);
    if (shouldReverse) {
      geometry.reverse();
    } else if (member.role !== "forward" && member.role !== "backward") {
      var referencePoint = points.length > 0 ? points[points.length - 1] : startStop;
      var distanceToStart = distanceMeters(referencePoint, geometry[0]);
      var distanceToEnd = distanceMeters(referencePoint, geometry[geometry.length - 1]);
      if (distanceToEnd < distanceToStart) {
        geometry.reverse();
      }
    }

    if (points.length > 0) {
      if (distanceMeters(points[points.length - 1], geometry[0]) > 150) {
        return null;
      }
      geometry.shift();
    }
    points = points.concat(geometry);
  }

  if (points.length < 2 || distanceMeters(points[0], startStop) > 250 || distanceMeters(points[points.length - 1], endStop) > 250) {
    return null;
  }
  return points;
}

function getStopSequenceGeometry(stops) {
  var points = [];
  var i = 0;
  for (i = 0; i < stops.length; i = i + 1) {
    if (Number.isFinite(stops[i].lat) && Number.isFinite(stops[i].lng)) {
      points.push({ lat: stops[i].lat, lng: stops[i].lng });
    }
  }
  return points.length > 1 ? points : null;
}

function findOsmJourneys(data, origin, destination) {
  var stopsById = {};
  var routes = [];
  var i = 0;
  for (i = 0; i < data.elements.length; i = i + 1) {
    var element = data.elements[i];
    if (element.type === "node" && isOsmStop(element.tags) && Number.isFinite(Number(element.lat)) && Number.isFinite(Number(element.lon))) {
      stopsById[String(element.id)] = {
        id: String(element.id),
        name: getOsmStopName(element),
        lat: Number(element.lat),
        lng: Number(element.lon),
        tags: element.tags
      };
    }
  }

  for (i = 0; i < data.elements.length; i = i + 1) {
    element = data.elements[i];
    if (element.type === "relation" && Number.isSafeInteger(Number(element.id)) && Number(element.id) > 0 && element.tags !== undefined && element.tags.route === "bus" && Array.isArray(element.members)) {
      var routeStops = [];
      var routeMemberIndexes = [];
      var memberIndex = 0;
      for (memberIndex = 0; memberIndex < element.members.length; memberIndex = memberIndex + 1) {
        var member = element.members[memberIndex];
        var stop = member.type === "node" ? stopsById[String(member.ref)] : undefined;
        if (stop !== undefined && (routeStops.length === 0 || routeStops[routeStops.length - 1].id !== stop.id)) {
          routeStops.push(stop);
          routeMemberIndexes.push(memberIndex);
        }
      }
      if (routeStops.length > 1) {
        routes.push({
          relation: element,
          name: element.tags.name || element.tags.ref || ("Unnamed OSM bus route (relation " + element.id + ")"),
          ref: element.tags.ref || "",
          operator: element.tags.operator || "",
          stops: routeStops,
          memberIndexes: routeMemberIndexes
        });
      }
    }
  }

  var routesByStopId = {};
  var routeStopById = {};
  var routeIndex = 0;
  for (routeIndex = 0; routeIndex < routes.length; routeIndex = routeIndex + 1) {
    var route = routes[routeIndex];
    var stopIndex = 0;
    for (stopIndex = 0; stopIndex < route.stops.length; stopIndex = stopIndex + 1) {
      var routeStop = route.stops[stopIndex];
      routeStopById[routeStop.id] = routeStop;
      if (routesByStopId[routeStop.id] === undefined) {
        routesByStopId[routeStop.id] = [];
      }
      routesByStopId[routeStop.id].push({ routeIndex: routeIndex, stopIndex: stopIndex });
    }
  }

  var routeStopIds = Object.keys(routeStopById);
  var nearbyStopsById = {};
  var firstStopIndex = 0;
  for (firstStopIndex = 0; firstStopIndex < routeStopIds.length; firstStopIndex = firstStopIndex + 1) {
    var firstStop = routeStopById[routeStopIds[firstStopIndex]];
    nearbyStopsById[firstStop.id] = [];
    var secondStopIndex = 0;
    for (secondStopIndex = 0; secondStopIndex < routeStopIds.length; secondStopIndex = secondStopIndex + 1) {
      var secondStop = routeStopById[routeStopIds[secondStopIndex]];
      var transferDistance = distanceMeters(firstStop, secondStop);
      if (transferDistance <= maxTransferWalkMeters) {
        nearbyStopsById[firstStop.id].push({
          stop: secondStop,
          distance: transferDistance
        });
      }
    }
  }

  var queue = [];
  var bestStateWalk = {};
  for (routeIndex = 0; routeIndex < routes.length; routeIndex = routeIndex + 1) {
    route = routes[routeIndex];
    for (stopIndex = 0; stopIndex < route.stops.length - 1; stopIndex = stopIndex + 1) {
      var startStop = route.stops[stopIndex];
      var startWalk = distanceMeters(origin, startStop);
      if (startWalk <= maxAccessWalkMeters) {
        var startStateKey = routeIndex + ":" + stopIndex + ":" + route.relation.id;
        if (bestStateWalk[startStateKey] === undefined || startWalk < bestStateWalk[startStateKey]) {
          bestStateWalk[startStateKey] = startWalk;
          queue.push({
            routeIndex: routeIndex,
            boardIndex: stopIndex,
            legs: [],
            visitedRouteIds: [String(route.relation.id)],
            walkingMeters: startWalk,
            startWalkingMeters: startWalk,
            rideStopCount: 0
          });
        }
      }
    }
  }

  queue.sort(function (a, b) {
    return a.walkingMeters - b.walkingMeters;
  });
  var journeys = [];
  var journeyKeys = {};
  var bestLegCount = null;
  var statesVisited = 0;
  var queueIndex = 0;
  for (queueIndex = 0; queueIndex < queue.length && statesVisited < maxRouteSearchStates; queueIndex = queueIndex + 1) {
    var state = queue[queueIndex];
    var currentLegCount = state.legs.length + 1;
    if (bestLegCount !== null && currentLegCount > bestLegCount) {
      break;
    }
    statesVisited = statesVisited + 1;
    route = routes[state.routeIndex];

    var alightIndex = 0;
    for (alightIndex = state.boardIndex + 1; alightIndex < route.stops.length; alightIndex = alightIndex + 1) {
      var alightStop = route.stops[alightIndex];
      var currentLeg = {
        relation: route.relation,
        routeName: route.name,
        ref: route.ref,
        operator: route.operator,
        boardStop: route.stops[state.boardIndex],
        alightStop: alightStop,
        startMemberIndex: route.memberIndexes[state.boardIndex],
        endMemberIndex: route.memberIndexes[alightIndex],
        stops: route.stops.slice(state.boardIndex, alightIndex + 1),
        geometry: null,
        geometryStatus: "idle",
        transferStop: null,
        transferWalkMeters: 0
      };
      var destinationWalk = distanceMeters(destination, alightStop);
      if (destinationWalk <= maxAccessWalkMeters) {
        var completedLegs = state.legs.concat(currentLeg);
        if (bestLegCount === null || completedLegs.length < bestLegCount) {
          bestLegCount = completedLegs.length;
          journeys = [];
          journeyKeys = {};
        }
        var journeyKey = "";
        var totalRideStopCount = state.rideStopCount + alightIndex - state.boardIndex;
        var legIndex = 0;
        for (legIndex = 0; legIndex < completedLegs.length; legIndex = legIndex + 1) {
          journeyKey = journeyKey + completedLegs[legIndex].relation.id + ":" +
            completedLegs[legIndex].boardStop.id + ":" + completedLegs[legIndex].alightStop.id + "|";
        }
        if (completedLegs.length === bestLegCount && journeyKeys[journeyKey] === undefined) {
          journeyKeys[journeyKey] = true;
          journeys.push({
            legs: completedLegs,
            startWalkingMeters: state.startWalkingMeters,
            endWalkingMeters: destinationWalk,
            totalWalkingMeters: state.walkingMeters + destinationWalk,
            rideStopCount: totalRideStopCount
          });
        }
      }

      if (state.legs.length >= maxBusTransfers) {
        continue;
      }
      var transferStops = nearbyStopsById[alightStop.id] || [];
      var nearbyIndex = 0;
      for (nearbyIndex = 0; nearbyIndex < transferStops.length; nearbyIndex = nearbyIndex + 1) {
        var transfer = transferStops[nearbyIndex];
        var nextEntries = routesByStopId[transfer.stop.id] || [];
        var nextEntryIndex = 0;
        for (nextEntryIndex = 0; nextEntryIndex < nextEntries.length; nextEntryIndex = nextEntryIndex + 1) {
          var nextEntry = nextEntries[nextEntryIndex];
          var nextRoute = routes[nextEntry.routeIndex];
          if (nextRoute.relation.id === route.relation.id ||
            nextEntry.stopIndex >= nextRoute.stops.length - 1 ||
            state.visitedRouteIds.indexOf(String(nextRoute.relation.id)) !== -1) {
            continue;
          }
          var transferLeg = {
            relation: currentLeg.relation,
            routeName: currentLeg.routeName,
            ref: currentLeg.ref,
            operator: currentLeg.operator,
            boardStop: currentLeg.boardStop,
            alightStop: currentLeg.alightStop,
            startMemberIndex: currentLeg.startMemberIndex,
            endMemberIndex: currentLeg.endMemberIndex,
            stops: currentLeg.stops,
            geometry: null,
            geometryStatus: "idle",
            transferStop: transfer.stop,
            transferWalkMeters: transfer.distance
          };
          var nextLegs = state.legs.concat(transferLeg);
          var nextVisitedRouteIds = state.visitedRouteIds.concat(String(nextRoute.relation.id));
          var nextStateKey = nextEntry.routeIndex + ":" + nextEntry.stopIndex + ":" + nextVisitedRouteIds.join(",");
          var nextWalkingMeters = state.walkingMeters + transfer.distance;
          if (bestStateWalk[nextStateKey] === undefined || nextWalkingMeters < bestStateWalk[nextStateKey]) {
            bestStateWalk[nextStateKey] = nextWalkingMeters;
            queue.push({
              routeIndex: nextEntry.routeIndex,
              boardIndex: nextEntry.stopIndex,
              legs: nextLegs,
              visitedRouteIds: nextVisitedRouteIds,
              walkingMeters: nextWalkingMeters,
              startWalkingMeters: state.startWalkingMeters,
              rideStopCount: state.rideStopCount + alightIndex - state.boardIndex
            });
          }
        }
      }
    }
  }

  journeys.sort(function (a, b) {
    return a.totalWalkingMeters - b.totalWalkingMeters || a.rideStopCount - b.rideStopCount;
  });
  return {
    journeys: journeys.slice(0, maxJourneyResults),
    searchLimitReached: queueIndex < queue.length && statesVisited >= maxRouteSearchStates
  };
}

function showOsmJourneyOnMap(journey, origin, destination) {
  if (map === null) {
    return;
  }
  clearMap();

  var boundsPoints = [];
  var originMarker = L.circleMarker([origin.lat, origin.lng], {
    radius: 8,
    color: "#166534",
    fillColor: "#22c55e",
    fillOpacity: 1
  }).addTo(map);
  originMarker.bindPopup("<strong>Start:</strong> " + escapeHtml(origin.displayName));
  markersList.push(originMarker);
  boundsPoints.push([origin.lat, origin.lng]);

  var destinationMarker = L.circleMarker([destination.lat, destination.lng], {
    radius: 8,
    color: "#991b1b",
    fillColor: "#ef4444",
    fillOpacity: 1
  }).addTo(map);
  destinationMarker.bindPopup("<strong>Destination:</strong> " + escapeHtml(destination.displayName));
  markersList.push(destinationMarker);
  boundsPoints.push([destination.lat, destination.lng]);

  var routeColors = ["#0f766e", "#c84b3a", "#6d28d9", "#b45309"];
  var legIndex = 0;
  for (legIndex = 0; legIndex < journey.legs.length; legIndex = legIndex + 1) {
    var leg = journey.legs[legIndex];
    var color = routeColors[legIndex % routeColors.length];
    var stopIndex = 0;
    for (stopIndex = 0; stopIndex < leg.stops.length; stopIndex = stopIndex + 1) {
      var stop = leg.stops[stopIndex];
      var marker = L.circleMarker([stop.lat, stop.lng], {
        radius: 5,
        color: color,
        fillColor: "#ffffff",
        fillOpacity: 1
      }).addTo(map);
      marker.bindPopup("Leg " + (legIndex + 1) + ": " + escapeHtml(stop.name));
      markersList.push(marker);
      boundsPoints.push([stop.lat, stop.lng]);
    }

    if (leg.geometry !== null) {
      var linePoints = [];
      var pointIndex = 0;
      for (pointIndex = 0; pointIndex < leg.geometry.length; pointIndex = pointIndex + 1) {
        linePoints.push([leg.geometry[pointIndex].lat, leg.geometry[pointIndex].lng]);
      }
      var lineOptions = {
        color: color,
        weight: 5
      };
      if (leg.geometryStatus === "approximate") {
        lineOptions.dashArray = "6 6";
      }
      var line = L.polyline(linePoints, lineOptions).addTo(map);
      line.bindPopup("Leg " + (legIndex + 1) + ": " + escapeHtml(leg.routeName) +
        (leg.geometryStatus === "approximate" ? " (approximate line between mapped stops)" : ""));
      routeLines.push(line);
      boundsPoints = boundsPoints.concat(linePoints);
    }
  }
  map.fitBounds(L.latLngBounds(boundsPoints).pad(0.18));
}

function showSearchLocationsOnMap(origin, destination) {
  if (map === null) {
    return;
  }
  clearMap();
  if (distanceMeters(origin, destination) < 1) {
    var singleMarker = L.marker([origin.lat, origin.lng]).addTo(map);
    singleMarker.bindPopup(escapeHtml(origin.displayName));
    markersList.push(singleMarker);
    map.setView([origin.lat, origin.lng], 15);
    return;
  }
  var boundsPoints = [[origin.lat, origin.lng], [destination.lat, destination.lng]];
  var originMarker = L.marker(boundsPoints[0]).addTo(map);
  originMarker.bindPopup("<strong>Start:</strong> " + escapeHtml(origin.displayName));
  var destinationMarker = L.marker(boundsPoints[1]).addTo(map);
  destinationMarker.bindPopup("<strong>Destination:</strong> " + escapeHtml(destination.displayName));
  markersList.push(originMarker, destinationMarker);
  map.fitBounds(L.latLngBounds(boundsPoints).pad(0.2));
}

function formatWalkingDistance(distanceMetersValue) {
  if (distanceMetersValue >= 1000) {
    return (distanceMetersValue / 1000).toFixed(1) + " km";
  }
  return Math.round(distanceMetersValue / 10) * 10 + " m";
}

function showOsmResults(journeys, origin, destination) {
  var results = document.getElementById("results");
  if (results === null) {
    return;
  }

  var html = "<h2>Suggested bus journeys from " + escapeHtml(origin.query) + " to " + escapeHtml(destination.query) + "</h2>";
  html = html + "<p>Journeys prioritize fewer transfers. Walking distances are straight-line estimates; mapped services may be incomplete, so verify them locally.</p>";
  if (currentSearchLimitReached) {
    html = html + "<p class=\"search-limit-note\">The planner reached its search limit. Additional mapped journeys may exist.</p>";
  }
  var i = 0;
  for (i = 0; i < journeys.length; i = i + 1) {
    var journey = journeys[i];
    var transferCount = journey.legs.length - 1;
    html = html + "<article class=\"route-card itinerary-card\">";
    html = html + "<h3>Option " + (i + 1) + ": " +
      (transferCount === 0 ? "no transfers" : transferCount + (transferCount === 1 ? " transfer" : " transfers")) + "</h3>";
    if (journey.startWalkingMeters >= 30) {
      html = html + "<p class=\"walking-step\">Walk about " + formatWalkingDistance(journey.startWalkingMeters) +
        " from your starting point to " + escapeHtml(journey.legs[0].boardStop.name) + ".</p>";
    }

    var legIndex = 0;
    for (legIndex = 0; legIndex < journey.legs.length; legIndex = legIndex + 1) {
      var leg = journey.legs[legIndex];
      var rideStopCount = leg.stops.length - 1;
      html = html + "<section class=\"journey-leg\">";
      html = html + "<h4>Bus " + (legIndex + 1) + ": " + escapeHtml(leg.routeName) + "</h4>";
      html = html + "<p>Board at <strong>" + escapeHtml(leg.boardStop.name) + "</strong>; ride to <strong>" +
        escapeHtml(leg.alightStop.name) + "</strong> (" + rideStopCount +
        (rideStopCount === 1 ? " stop).</p>" : " stops).</p>");
      if (leg.ref !== "") {
        html = html + "<p>Route reference: " + escapeHtml(leg.ref) + "</p>";
      }
      if (leg.operator !== "") {
        html = html + "<p>Operator: " + escapeHtml(leg.operator) + "</p>";
      }
      html = html + "<p><a href=\"https://www.openstreetmap.org/relation/" + leg.relation.id +
        "\" target=\"_blank\" rel=\"noopener noreferrer\">Verify this route in OpenStreetMap</a></p>";
      if (leg.geometryStatus === "loading") {
        html = html + "<p class=\"route-line-status\">Loading the mapped route line...</p>";
      } else if (leg.geometryStatus === "approximate") {
        html = html + "<p class=\"route-line-status\">Street geometry is incomplete; the dashed map line connects mapped stops approximately.</p>";
      } else if (leg.geometryStatus === "unavailable") {
        html = html + "<p class=\"route-line-status\">Route line unavailable; mapped stops are still shown.</p>";
      }
      html = html + "<details><summary>Show stops for this bus</summary><ol class=\"stop-list\">";
      var stopIndex = 0;
      for (stopIndex = 0; stopIndex < leg.stops.length; stopIndex = stopIndex + 1) {
        html = html + "<li>" + escapeHtml(leg.stops[stopIndex].name) + "</li>";
      }
      html = html + "</ol></details>";
      html = html + "</section>";

      if (leg.transferStop !== null) {
        var nextLeg = journey.legs[legIndex + 1];
        html = html + "<p class=\"transfer-step\">";
        if (leg.transferWalkMeters < 30 && leg.alightStop.id === nextLeg.boardStop.id) {
          html = html + "Change buses at " + escapeHtml(leg.alightStop.name) +
            " and board " + escapeHtml(nextLeg.routeName) + ".";
        } else {
          html = html + "Change buses: walk about " + formatWalkingDistance(leg.transferWalkMeters) +
            " from " + escapeHtml(leg.alightStop.name) + " to " + escapeHtml(nextLeg.boardStop.name) +
            ", then board " + escapeHtml(nextLeg.routeName) + ".";
        }
        html = html + "</p>";
      }
    }

    if (journey.endWalkingMeters >= 30) {
      var finalLeg = journey.legs[journey.legs.length - 1];
      html = html + "<p class=\"walking-step\">Walk about " + formatWalkingDistance(journey.endWalkingMeters) +
        " from " + escapeHtml(finalLeg.alightStop.name) + " to your destination.</p>";
    }
    html = html + "<button type=\"button\" onclick=\"showOsmJourneyOption(" + i + ")\">Show this journey on the map</button>";
    html = html + "</article>";
  }
  results.innerHTML = html;
}

async function loadOsmRouteGeometry(searchId, journey, origin, destination) {
  if (journey.geometryRequestPending) {
    return;
  }
  journey.geometryRequestPending = true;
  var pendingLegIndex = 0;
  for (pendingLegIndex = 0; pendingLegIndex < journey.legs.length; pendingLegIndex = pendingLegIndex + 1) {
    journey.legs[pendingLegIndex].geometryStatus = "loading";
  }
  showOsmResults(currentJourneys, origin, destination);
  try {
    var data = await getOsmRouteGeometry(journey.legs);
    if (searchId !== currentSearchId) {
      return;
    }

    var waysById = {};
    var i = 0;
    for (i = 0; i < data.elements.length; i = i + 1) {
      if (data.elements[i].type === "way") {
        waysById[data.elements[i].id] = data.elements[i];
      }
    }
    for (i = 0; i < journey.legs.length; i = i + 1) {
      var leg = journey.legs[i];
      leg.geometry = getRouteGeometry(
        leg.relation,
        leg.startMemberIndex,
        leg.endMemberIndex,
        waysById,
        leg.boardStop,
        leg.alightStop
      );
      if (leg.geometry !== null) {
        leg.geometryStatus = "ready";
      } else {
        leg.geometry = getStopSequenceGeometry(leg.stops);
        leg.geometryStatus = leg.geometry === null ? "unavailable" : "approximate";
      }
    }
    showOsmResults(currentJourneys, origin, destination);
    showOsmJourneyOnMap(currentJourneys[activeJourneyIndex], origin, destination);
  } catch (error) {
    if (searchId !== currentSearchId) {
      return;
    }
    console.warn("Could not load mapped route geometry:", error);
    var i = 0;
    for (i = 0; i < journey.legs.length; i = i + 1) {
      journey.legs[i].geometry = getStopSequenceGeometry(journey.legs[i].stops);
      journey.legs[i].geometryStatus = journey.legs[i].geometry === null ? "unavailable" : "approximate";
    }
    showOsmResults(currentJourneys, origin, destination);
    showOsmJourneyOnMap(currentJourneys[activeJourneyIndex], origin, destination);
  } finally {
    journey.geometryRequestPending = false;
  }
}

function showOsmJourneyOption(index) {
  if (currentJourneys[index] !== undefined && currentSearchPlaces !== null) {
    activeJourneyIndex = index;
    var journey = currentJourneys[index];
    openMapPanel();
    var needsGeometry = false;
    var legIndex = 0;
    for (legIndex = 0; legIndex < journey.legs.length; legIndex = legIndex + 1) {
      if (journey.legs[legIndex].geometryStatus === "idle" ||
        journey.legs[legIndex].geometryStatus === "unavailable") {
        needsGeometry = true;
        break;
      }
    }
    if (needsGeometry) {
      loadOsmRouteGeometry(currentSearchId, journey, currentSearchPlaces.origin, currentSearchPlaces.destination);
    }
  }
}

// Searches OSM only after the user submits; the local place suggestions never call Nominatim.
async function searchRoutes() {
  var startInput = document.getElementById("startInput");
  var endInput = document.getElementById("endInput");
  var errorMsg = document.getElementById("errorMsg");
  var results = document.getElementById("results");
  var searchBtn = document.getElementById("searchBtn");
  var swapBtn = document.getElementById("swapBtn");
  var mapDisclosure = document.getElementById("mapDisclosure");

  if (searchInProgress) {
    return;
  }

  currentSearchId = currentSearchId + 1;
  var searchId = currentSearchId;
  if (results !== null) {
    results.innerHTML = "";
  }
  if (errorMsg !== null) {
    errorMsg.textContent = "";
  }
  currentJourneys = [];
  currentSearchPlaces = null;
  currentSearchLimitReached = false;
  activeJourneyIndex = 0;

  var startQuery = startInput.value.trim();
  var destinationQuery = endInput.value.trim();
  if (startQuery === "" || destinationQuery === "") {
    if (errorMsg !== null) {
      errorMsg.textContent = "Please enter both starting point and destination.";
    }
    clearMap();
    return;
  }

  if (startQuery.toLowerCase() === destinationQuery.toLowerCase()) {
    if (errorMsg !== null) {
      errorMsg.textContent = "Starting point and destination cannot be the same.";
    }
    clearMap();
    return;
  }

  searchInProgress = true;
  startInput.disabled = true;
  endInput.disabled = true;
  if (swapBtn !== null) {
    swapBtn.disabled = true;
  }
  if (searchBtn !== null) {
    searchBtn.disabled = true;
    searchBtn.textContent = "Searching...";
  }
  var origin = null;
  var destination = null;
  try {
    if (results !== null) {
      results.innerHTML = "<p>Searching OpenStreetMap for locations and mapped bus routes...</p>";
    }
    clearMap();
    origin = await getGeocodedPlace(startQuery);
    if (origin === null) {
      if (errorMsg !== null) {
        errorMsg.textContent = "Could not find the starting point in Nepal. Try a more specific place name.";
      }
      if (results !== null) {
        results.innerHTML = "";
      }
      return;
    }
    destination = await getGeocodedPlace(destinationQuery);
    if (destination === null) {
      if (errorMsg !== null) {
        errorMsg.textContent = "Could not find the destination in Nepal. Try a more specific place name.";
      }
      if (results !== null) {
        results.innerHTML = "";
      }
      showSearchLocationsOnMap(origin, origin);
      return;
    }
    if (distanceMeters(origin, destination) < 20) {
      if (errorMsg !== null) {
        errorMsg.textContent = "Starting point and destination resolve to the same location.";
      }
      if (results !== null) {
        results.innerHTML = "";
      }
      showSearchLocationsOnMap(origin, destination);
      return;
    }

    currentSearchPlaces = { origin: origin, destination: destination };
    var data = await getOsmTransitData(origin, destination);
    var journeySearch = findOsmJourneys(data, origin, destination);
    currentJourneys = journeySearch.journeys;
    currentSearchLimitReached = journeySearch.searchLimitReached;
    if (currentJourneys.length > 0) {
      activeJourneyIndex = 0;
      showOsmResults(currentJourneys, origin, destination);
      showOsmJourneyOnMap(currentJourneys[0], origin, destination);
      if (mapDisclosure !== null && mapDisclosure.open) {
        loadOsmRouteGeometry(searchId, currentJourneys[0], origin, destination);
      }
    } else {
      if (results !== null) {
        results.innerHTML = "";
      }
      showSearchLocationsOnMap(origin, destination);
      if (errorMsg !== null) {
        errorMsg.textContent = currentSearchLimitReached
          ? "The planner reached its search limit without finding a mapped journey. More options may exist; try a more specific place or search again later."
          : "No mapped bus journey was found within the current walking and transfer limits. OpenStreetMap coverage may be missing; this does not mean no bus service exists.";
      }
    }
  } catch (error) {
    console.error("OpenStreetMap route search failed:", error);
    var errorMessage = error !== null && typeof error.message === "string" ? error.message : "";
    if (results !== null) {
      results.innerHTML = "";
    }
    if (origin !== null && destination !== null) {
      showSearchLocationsOnMap(origin, destination);
    } else {
      clearMap();
    }
    if (errorMsg !== null) {
      if (errorMessage === "nominatim-rate-limit") {
        errorMsg.textContent = "The location search is temporarily rate-limited. Please wait a moment and try again.";
      } else if (errorMessage === "nominatim-timeout") {
        errorMsg.textContent = "The OpenStreetMap service took too long to respond. Please try again.";
      } else if (errorMessage === "overpass-timeout" || errorMessage === "overpass-unavailable") {
        showTransitRetryError(errorMsg);
      } else if (errorMessage.indexOf("nominatim") === 0) {
        errorMsg.textContent = "The OpenStreetMap location service is unavailable right now. Please try again later.";
      } else {
        errorMsg.textContent = "The OpenStreetMap transit service is unavailable right now. Please try again later.";
      }
    }
  } finally {
    searchInProgress = false;
    startInput.disabled = false;
    endInput.disabled = false;
    if (swapBtn !== null) {
      swapBtn.disabled = false;
    }
    if (searchBtn !== null) {
      searchBtn.disabled = false;
      searchBtn.textContent = "Find my journey";
    }
  }
}

function clearMap() {
  if (map === null) {
    return;
  }
  var i = 0;
  for (i = 0; i < markersList.length; i = i + 1) {
    markersList[i].remove();
  }
  markersList = [];
  for (i = 0; i < routeLines.length; i = i + 1) {
    routeLines[i].remove();
  }
  routeLines = [];
}

function showAllRoutes() {
  var routeList = document.getElementById("routeList");
  if (routeList === null) {
    return;
  }

  var html = "";
  var i = 0;
  for (i = 0; i < routes.length; i = i + 1) {
    var route = routes[i];
    var endIndex = route.stops.length - 1;
    var distance = getTripDistanceKm(route, 0, endIndex);
    var fare = getTripFare(route, distance);
    html = html + "<div class=\"route-card\">";
    html = html + "<h2>" + route.routeName + "</h2>";
    html = html + "<p>Vehicle: " + route.vehicleType + "</p>";
    html = html + "<p>First stop: " + route.stops[0] + "</p>";
    html = html + "<p>Last stop: " + route.stops[endIndex] + "</p>";
    html = html + "<p>Number of stops: " + route.stops.length + "</p>";
    html = html + "<p>Estimated full-route distance: " + distance.toFixed(1) + " km</p>";
    html = html + "<p>Estimated full-route fare: " + fare + " NPR</p>";
    html = html + "<button type=\"button\" onclick=\"toggleStops(" + route.id + ")\">View Stops</button>";
    html = html + "<ul class=\"stop-list\" id=\"stops-" + route.id + "\" style=\"display:none\">";
    var stopIndex = 0;
    for (stopIndex = 0; stopIndex < route.stops.length; stopIndex = stopIndex + 1) {
      html = html + "<li>" + route.stops[stopIndex] + "</li>";
    }
    html = html + "</ul>";
    html = html + "</div>";
  }
  routeList.innerHTML = html;
}

function toggleStops(id) {
  var stopList = document.getElementById("stops-" + id);
  if (stopList !== null) {
    if (stopList.style.display === "none") {
      stopList.style.display = "";
    } else {
      stopList.style.display = "none";
    }
  }
}

function filterRoutes() {
  var searchBox = document.getElementById("searchBox");
  var cards = document.querySelectorAll(".route-card");
  var noRoutesMessage = document.getElementById("noRoutesMessage");
  if (searchBox === null) {
    return;
  }
  var text = searchBox.value.trim().toLowerCase();
  var i = 0;
  var hasMatch = false;
  for (i = 0; i < cards.length; i = i + 1) {
    var cardText = cards[i].textContent.toLowerCase();
    if (cardText.indexOf(text) === -1) {
      cards[i].style.display = "none";
    } else {
      cards[i].style.display = "";
      hasMatch = true;
    }
  }
  if (noRoutesMessage !== null) {
    noRoutesMessage.hidden = hasMatch;
  }
}
