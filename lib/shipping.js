'use strict';

const crypto = require('node:crypto');

const TRACK_API_BASE = 'https://api.17track.net/track/v2.4';
const NOTIFY_STATUSES = new Set([
  'in_transit', 'arrived_country', 'ready_for_pickup', 'out_for_delivery',
  'delivery_failed', 'delivered', 'exception'
]);

function env(name, fallback = '') {
  const value = String(process.env[name] == null ? fallback : process.env[name]).trim();
  return value.replace(/^["']|["']$/g, '');
}

function normalizeTrackingNumber(value) {
  const number = String(value || '').trim().replace(/\s+/g, '');
  // Never shorten an invalid ID into a different shipment's valid ID.
  return number.length <= 50 ? number : '';
}

function normalizeCarrierCode(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function inferCarrierCode(trackingNumber) {
  const number = normalizeTrackingNumber(trackingNumber).toUpperCase();
  // DSVPH numbers used by AliExpress/Cainiao in Israel are handled by
  // 17TRACK's dedicated "DSV e-Commerce IL" carrier.
  if (number.startsWith('DSVPH')) return 100298;
  return null;
}

function isAlibabaLogisticsNumber(value) {
  return /^ALS[0-9]+$/i.test(normalizeTrackingNumber(value));
}

function is17TrackConfigured() {
  return Boolean(env('VERSANS_17TRACK_API_KEY'));
}

// All 17TRACK endpoints share a single in-process queue and cooldown.
const TRACK_REQUEST_SPACING_MS = 550;
let trackQueue = Promise.resolve();
let nextTrackRequestAt = 0;
let trackCooldownUntil = 0;

function is17TrackRateLimited(error) {
  return error?.status === 429 || error?.code === '17track_rate_limited';
}

function get17TrackCooldownUntil() {
  return trackCooldownUntil;
}

function trackRateLimitError() {
  return Object.assign(new Error('17track_http_429'), {
    code: '17track_rate_limited', status: 429, retryAt: trackCooldownUntil
  });
}

function setTrackCooldown(response) {
  const now = Date.now();
  const raw = response.headers?.get?.('retry-after');
  const seconds = raw != null && /^\d+(?:\.\d+)?$/.test(raw.trim()) ? Number(raw) : NaN;
  const date = raw && !Number.isFinite(seconds) ? Date.parse(raw) : NaN;
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Number.isFinite(date) ? date - now : 60000;
  trackCooldownUntil = Math.max(trackCooldownUntil, now + Math.max(10000, delay));
  console.warn('17TRACK rate limited; requests paused until', new Date(trackCooldownUntil).toISOString());
}

async function trackRequest(endpoint, items, timeoutMs = 15000) {
  if (Date.now() < trackCooldownUntil) throw trackRateLimitError();
  const request = trackQueue.then(async () => {
    if (Date.now() < trackCooldownUntil) throw trackRateLimitError();
    const wait = nextTrackRequestAt - Date.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    if (Date.now() < trackCooldownUntil) throw trackRateLimitError();
    nextTrackRequestAt = Date.now() + TRACK_REQUEST_SPACING_MS;
    return performTrackRequest(endpoint, items, timeoutMs);
  });
  // An unsuccessful call must never poison the queue.
  trackQueue = request.catch(() => {});
  return request;
}

async function performTrackRequest(endpoint, items, timeoutMs = 15000) {
  if (items.some(item => !/^[A-Za-z0-9-]{5,50}$/.test(item.number))) {
    const error = new Error('invalid_tracking_number'); error.code = error.message; throw error;
  }
  const key = env('VERSANS_17TRACK_API_KEY');
  if (!key) {
    const error = new Error('17track_not_configured');
    error.code = '17track_not_configured';
    throw error;
  }
  const response = await fetch(`${TRACK_API_BASE}/${endpoint}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', '17token': key },
    body: JSON.stringify(items),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (response.status === 429) {
    setTrackCooldown(response);
    throw trackRateLimitError();
  }
  let payload = null;
  try { payload = await response.json(); } catch (_) { payload = null; }
  if (!response.ok) {
    const error = new Error(`17track_http_${response.status}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  if (!payload || (payload.code != null && Number(payload.code) !== 0)) {
    const error = new Error('17track_api_rejected');
    error.code = '17track_api_rejected'; error.payload = payload; throw error;
  }
  return payload;
}

function registrationRejected(payload, trackingNumber) {
  const rejected = payload && payload.data && Array.isArray(payload.data.rejected) ? payload.data.rejected : [];
  return rejected.find((item) => normalizeTrackingNumber(item && item.number) === trackingNumber) || null;
}

async function register17Track(trackingNumber, carrierCode = null, options = {}) {
  const number = normalizeTrackingNumber(trackingNumber);
  const explicitCarrier = normalizeCarrierCode(carrierCode);
  const inferredCarrier = inferCarrierCode(number);
  // Alibaba marketplace references are not addressed to the VerSans buyer
  // at every leg. Match the public number-only lookup without contact filters.
  const extra = isAlibabaLogisticsNumber(number) ? {} : (options && typeof options === 'object' ? options : {});

  function buildItem(carrier = null) {
    const item = { number };
    if (carrier) item.carrier = carrier;
    if (extra.originCountry) item.origin_country = String(extra.originCountry).trim().toUpperCase().slice(0, 2);
    if (extra.destinationCountry) item.destination_country = String(extra.destinationCountry).trim().toUpperCase().slice(0, 2);
    if (extra.destinationPostalCode) item.destination_postal_code = String(extra.destinationPostalCode).trim().slice(0, 24);
    if (extra.destinationCity) item.destination_city = String(extra.destinationCity).trim().slice(0, 100);
    if (extra.consignee) item.consignee = String(extra.consignee).trim().slice(0, 120);
    if (extra.phoneNumber) item.phone_number = String(extra.phoneNumber).trim().slice(0, 40);
    if (extra.phoneNumberLast4) item.phone_number_last_4 = String(extra.phoneNumberLast4).replace(/\D/g, '').slice(-4);
    if (extra.lang) item.lang = String(extra.lang).trim().slice(0, 10);
    return item;
  }

  async function attempt(carrier = null) {
    const payload = await trackRequest('register', [buildItem(carrier)]);
    const rejected = registrationRejected(payload, number);
    const accepted = payload && payload.data && Array.isArray(payload.data.accepted)
      ? payload.data.accepted.find((entry) => normalizeTrackingNumber(entry && entry.number) === number)
      : null;
    return { payload, rejected, accepted };
  }

  // If the admin explicitly provided a carrier, respect it. Otherwise let
  // 17TRACK auto-detect first using destination/contact metadata. For numbers
  // like DSVPH this avoids prematurely locking the shipment to a last-mile
  // carrier when 17TRACK can identify a richer upstream source itself.
  let result = await attempt(explicitCarrier);

  const rejectedCode = Number(result.rejected && result.rejected.error && result.rejected.error.code);
  if (!explicitCarrier && result.rejected && rejectedCode === -18019903 && inferredCarrier) {
    result = await attempt(inferredCarrier);
  }

  // Already registered / duplicate should not block local shipment creation.
  const finalRejectedCode = Number(result.rejected && result.rejected.error && result.rejected.error.code);
  if (result.rejected && finalRejectedCode !== -18019901) {
    const error = new Error((result.rejected.error && result.rejected.error.message) || '17track_registration_rejected');
    error.code = finalRejectedCode || '17track_registration_rejected';
    error.payload = result.payload;
    throw error;
  }

  return {
    payload: result.payload,
    carrierCode: normalizeCarrierCode(result.accepted && result.accepted.carrier) || explicitCarrier || inferredCarrier || null
  };
}

async function stop17Track(trackingNumber, carrierCode = null) {
  const item = { number: normalizeTrackingNumber(trackingNumber) };
  const carrier = normalizeCarrierCode(carrierCode) || inferCarrierCode(item.number);
  if (carrier) item.carrier = carrier;
  return trackRequest('stoptrack', [item]);
}

function trackingQueryItem(trackingNumber, carrierCode = null, options = {}) {
  const item = { number: normalizeTrackingNumber(trackingNumber) };
  const extra = options && typeof options === 'object' ? options : {};
  const explicitCarrier = normalizeCarrierCode(carrierCode);
  const carrier = explicitCarrier || (extra.skipCarrierInference ? null : inferCarrierCode(item.number));
  if (carrier) item.carrier = carrier;

  // 17TRACK v2.4 supports destination/contact details on detail and realtime
  // queries. Some carriers require these fields before they return events at
  // all. DSV e-Commerce IL / marketplace last-mile shipments are a practical
  // example, so always pass the order details we already have instead of only
  // the tracking number.
  if (extra.originCountry) item.origin_country = String(extra.originCountry).trim().toUpperCase().slice(0, 2);
  if (extra.destinationCountry) item.destination_country = String(extra.destinationCountry).trim().toUpperCase().slice(0, 2);
  if (extra.destinationPostalCode) item.destination_postal_code = String(extra.destinationPostalCode).trim().slice(0, 24);
  if (extra.destinationCity) item.destination_city = String(extra.destinationCity).trim().slice(0, 100);
  if (extra.consignee) item.consignee = String(extra.consignee).trim().slice(0, 120);
  if (extra.phoneNumber) item.phone_number = String(extra.phoneNumber).trim().slice(0, 40);
  if (extra.phoneNumberLast4) item.phone_number_last_4 = String(extra.phoneNumberLast4).replace(/\D/g, '').slice(-4);
  if (extra.lang) item.lang = String(extra.lang).trim().slice(0, 10);
  if (extra.cacheLevel === 'Standard' || extra.cacheLevel === 'Instant') item.cacheLevel = extra.cacheLevel;
  return item;
}

function acceptedTrackingEntries(payload, trackingNumber) {
  const number = normalizeTrackingNumber(trackingNumber);
  const accepted = payload && payload.data && Array.isArray(payload.data.accepted) ? payload.data.accepted : [];
  return accepted.filter((entry) => normalizeTrackingNumber(entry && entry.number) === number);
}

function trackingEntryEventCount(entry) {
  const trackInfo = entry && entry.track_info && typeof entry.track_info === 'object' ? entry.track_info : {};
  const tracking = trackInfo.tracking && typeof trackInfo.tracking === 'object' ? trackInfo.tracking : {};
  const providers = Array.isArray(tracking.providers) ? tracking.providers : [];
  let count = 0;
  for (const provider of providers) count += Array.isArray(provider && provider.events) ? provider.events.length : 0;
  return count;
}

function trackingEntryScore(entry) {
  if (!entry || typeof entry !== 'object') return -1;
  const trackInfo = entry.track_info && typeof entry.track_info === 'object' ? entry.track_info : {};
  const latestStatus = trackInfo.latest_status && typeof trackInfo.latest_status === 'object' ? trackInfo.latest_status : {};
  const latestEvent = trackInfo.latest_event && typeof trackInfo.latest_event === 'object' ? trackInfo.latest_event : null;
  const eventCount = trackingEntryEventCount(entry);
  let score = eventCount * 20;
  if (latestEvent && (latestEvent.description || latestEvent.time_utc || latestEvent.time_iso || latestEvent.location)) score += 500;
  if (latestStatus.status && latestStatus.status !== 'NotFound') score += 300;
  if (trackInfo.tracking && typeof trackInfo.tracking === 'object') score += 25;
  if (entry.carrier) score += 1;
  return score;
}

function bestTrackingEntry(entries) {
  const rows = Array.isArray(entries) ? entries.filter(Boolean) : [];
  rows.sort((a, b) => {
    const aScore = trackingEntryScore(a), bScore = trackingEntryScore(b);
    const aTime = parseTimestamp(a.track_info?.latest_event?.time_utc || a.track_info?.latest_event?.time_iso || newestProviderEvent(a.track_info)?.time_utc || newestProviderEvent(a.track_info)?.time_iso);
    const bTime = parseTimestamp(b.track_info?.latest_event?.time_utc || b.track_info?.latest_event?.time_iso || newestProviderEvent(b.track_info)?.time_utc || newestProviderEvent(b.track_info)?.time_iso);
    return aScore >= 300 && bScore >= 300 && aTime && bTime && aTime !== bTime ? bTime - aTime : bScore - aScore;
  });
  return rows[0] || null;
}

function entryHasUsefulTracking(entry) {
  return trackingEntryScore(entry) >= 300 || trackingEntryEventCount(entry) > 0;
}

async function get17TrackInfo(trackingNumber, carrierCode = null, options = {}) {
  const extra = options && typeof options === 'object' ? options : {};
  const alibaba = isAlibabaLogisticsNumber(trackingNumber);
  const item = alibaba ? trackingQueryItem(trackingNumber, null, { skipCarrierInference: true }) : trackingQueryItem(trackingNumber, carrierCode, extra);
  let candidates = [], initialError = null;
  try {
    const payload = await trackRequest('gettrackinfo', [item]);
    candidates = acceptedTrackingEntries(payload, item.number);
  } catch (error) {
    if (is17TrackRateLimited(error) || !alibaba || !normalizeCarrierCode(carrierCode)) throw error;
    initialError = error;
  }
  let best = bestTrackingEntry(candidates);

  // Some AliExpress/Cainiao shipments are handed to a destination carrier such
  // as DSV. 17TRACK may accept the destination carrier registration but return
  // no events for that carrier while another matched carrier contains the
  // actual cross-border history. If the scoped result is empty, retry without a
  // carrier so 17TRACK can evaluate every matching carrier for the same number.
  if (!entryHasUsefulTracking(best) && alibaba && normalizeCarrierCode(carrierCode) && !extra.skipAutoCarrierFallback) {
    try {
      const scoped = trackingQueryItem(trackingNumber, carrierCode);
      const payload = await trackRequest('gettrackinfo', [scoped]);
      candidates = candidates.concat(acceptedTrackingEntries(payload, item.number));
      best = bestTrackingEntry(candidates);
      initialError = null;
    } catch (error) { if (is17TrackRateLimited(error)) throw error; if (initialError) throw initialError; }
  }
  if (initialError) throw initialError;
  if (!entryHasUsefulTracking(best) && item.carrier && !extra.skipAutoCarrierFallback) {
    try {
      const autoItem = trackingQueryItem(trackingNumber, null, { ...extra, skipCarrierInference: true });
      const autoPayload = await trackRequest('gettrackinfo', [autoItem]);
      candidates = candidates.concat(acceptedTrackingEntries(autoPayload, autoItem.number));
      best = bestTrackingEntry(candidates);
    } catch (error) { if (is17TrackRateLimited(error)) throw error; }
  }

  // 17TRACK's API does not expose Cainiao marketplace history for every
  // AliExpress logistics reference. When 17TRACK has only NotFound data, use
  // Cainiao's own tracking response as a read-only fallback. This is especially
  // useful for marketplace numbers that later hand off to a local carrier such
  // as DSV in Israel. Once 17TRACK starts returning real carrier events, those
  // remain the preferred source.
  if (!entryHasUsefulTracking(best) && !extra.skipCainiaoFallback) {
    try {
      const cainiao = await getCainiaoTrackingEntry(trackingNumber);
      if (entryHasUsefulTracking(cainiao)) best = cainiao;
    } catch (_) {}
  }

  return best;
}

// The documented default is Standard, so omit cacheLevel on a parameter
// rejection. The explicit Instant mode has a numeric form in the v2.4 table.
async function requestRealTime(item) {
  try {
    const payload = await trackRequest('getRealTimeTrackInfo', [item], 35000);
    if (!acceptedTrackingEntries(payload, item.number).length) {
      const rejected = registrationRejected(payload, item.number);
      if (rejected) {
        const error = new Error('17track_realtime_rejected'); error.payload = payload; throw error;
      }
    }
    return payload;
  } catch (error) {
    if (is17TrackRateLimited(error)) throw error;
    const rejected = registrationRejected(error.payload, item.number);
    const message = [error.payload?.message, error.payload?.error?.message, rejected?.error?.message].filter(Boolean).join(' ');
    if (!/cache.?level|parameter|param.*invalid|invalid.*param/i.test(message) && error.status !== 400) throw error;
    const retry = { ...item };
    if (retry.cacheLevel === 'Instant') retry.cacheLevel = 1;
    else delete retry.cacheLevel;
    const payload = await trackRequest('getRealTimeTrackInfo', [retry], 35000);
    if (registrationRejected(payload, item.number) && !acceptedTrackingEntries(payload, item.number).length) throw error;
    return payload;
  }
}

async function get17TrackRealTimeInfo(trackingNumber, carrierCode = null, options = {}) {
  const extra = options && typeof options === 'object' ? options : {};
  const cacheLevel = extra.instant ? 'Instant' : 'Standard';
  const alibaba = isAlibabaLogisticsNumber(trackingNumber);
  // For registered Alibaba shipments explicitly query the saved carrier, without buyer metadata.
  // Keep manual refresh a genuine provider query; the background refresh
  // uses the free registered snapshot. Avoid extra paid filter retries for ALS.
  const initial = alibaba ? trackingQueryItem(trackingNumber, carrierCode, { cacheLevel, skipCarrierInference: true }) : trackingQueryItem(trackingNumber, carrierCode, extra.instant && /^SF[0-9]+$/i.test(normalizeTrackingNumber(trackingNumber)) ? { cacheLevel } : { ...extra, cacheLevel });
  const queries = [initial];
  // A domestic supplier leg can have a different recipient than the buyer.
  // Try the tracking number without customer/address/language filters first
  // when the original request has no events, then try carrier auto-detection.
  if (!alibaba && !extra.skipAutoCarrierFallback && !extra.instant) {
    queries.push(trackingQueryItem(trackingNumber, carrierCode, { cacheLevel }));
    queries.push(trackingQueryItem(trackingNumber, null, { cacheLevel, skipCarrierInference: true }));
  }
  let candidates = [], lastError = null, successful = false;
  const seen = new Set();
  for (const item of queries) {
    const key = JSON.stringify(item);
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const payload = await requestRealTime(item);
      successful = true;
      candidates = candidates.concat(acceptedTrackingEntries(payload, item.number));
      if (entryHasUsefulTracking(bestTrackingEntry(candidates))) break;
    } catch (error) { if (is17TrackRateLimited(error)) throw error; lastError = error; }
  }
  let best = bestTrackingEntry(candidates);
  // An accepted NotFound response is not a successful tracking result. Look
  // at the registered snapshot too before falling back to Cainiao.
  if (!entryHasUsefulTracking(best) && !extra.skipStoredFallback) {
    try {
      const cached = await get17TrackInfo(trackingNumber, carrierCode, { ...extra, skipCainiaoFallback: true });
      if (cached) { successful = true; candidates.push(cached); best = bestTrackingEntry(candidates); }
    } catch (error) { if (is17TrackRateLimited(error)) throw error; lastError = error; }
  }
  if (!entryHasUsefulTracking(best) && !extra.skipCainiaoFallback) {
    try {
      const cainiao = await getCainiaoTrackingEntry(trackingNumber);
      if (entryHasUsefulTracking(cainiao)) best = cainiao;
    } catch (_) {}
  }
  if (!best && !successful && lastError) throw lastError;
  return best;
}

// Standalone lookup: one Standard query, no registration, local persistence or fallback.
async function lookup17TrackNumber(trackingNumber, carrierCode = null) {
  const item = trackingQueryItem(trackingNumber, carrierCode, { cacheLevel: 'Standard', skipCarrierInference: true });
  const payload = await requestRealTime(item);
  const entry = bestTrackingEntry(acceptedTrackingEntries(payload, item.number));
  if (entry) return entry;
  // Do not pretend an API error or quota rejection means a parcel does not exist.
  const rejected = registrationRejected(payload, item.number);
  if (Number(payload.code) !== 0 || rejected) {
    const error = new Error('tracking_lookup_rejected'); error.code = error.message; throw error;
  }
  return null;
}

function cainiaoFallbackEnabled() {
  const value = env('VERSANS_CAINIAO_FALLBACK', '1').toLowerCase();
  return !['0', 'false', 'off', 'no'].includes(value);
}

function cainiaoEpoch(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n > 1e12 ? Math.trunc(n) : Math.trunc(n * 1000);
}

function cainiaoDescription(detail) {
  if (!detail || typeof detail !== 'object') return '';
  // Keep the richest human-readable text Cainiao exposes. AliExpress tracking
  // can surface last-mile pickup instructions (code/locker/address/hours) in
  // these fields, and we need the full text for the pickup parser.
  const values = [detail.desc, detail.standerdDesc, detail.descTitle, detail.content, detail.remark]
    .map((value) => String(value == null ? '' : value).trim())
    .filter(Boolean);
  return [...new Set(values)].join('\n').trim();
}

function cainiaoIsLocalEvent(detail, module) {
  const action = String(detail && detail.actionCode || '').toUpperCase();
  const text = [cainiaoDescription(detail), module && module.statusDesc].filter(Boolean).join(' ').toLowerCase();
  if (action.startsWith('CC_IM_')) return true;
  if (['GTMS_SIGNED', 'GTMS_DO_DEPART'].includes(action)) return true;
  return /(destination country|arrived in destination|arrived at destination|import customs|local delivery|local carrier|last mile|out for delivery|ready for (pickup|collection)|available for (pickup|collection)|pickup point|collection point|delivered|delivery completed|נא\s*לאסוף|מוכן\s*לאיסוף|מוכנה\s*לאיסוף|זמין\s*לאיסוף|זמינה\s*לאיסוף|נקודת\s*איסוף|קוד\s*איסוף|מספר\s*ארונית|החבילה\s+שלך\s+הגיעה\s+ל-?)/i.test(text);
}

function cainiaoStatus(detail, module) {
  const action = String(detail && detail.actionCode || '').toUpperCase();
  const text = [cainiaoDescription(detail), module && module.statusDesc, module && module.status].filter(Boolean).join(' ').toLowerCase();
  if (action === 'GTMS_SIGNED' || /(^|\b)(delivered|delivery completed|signed for)(\b|$)/i.test(text)) return { status: 'Delivered', subStatus: null };
  if (/ready for (pickup|collection)|available for (pickup|collection)|awaiting (pickup|collection)|pickup point|collection point|נא\s*לאסוף|מוכן\s*לאיסוף|מוכנה\s*לאיסוף|זמין\s*לאיסוף|זמינה\s*לאיסוף|נקודת\s*איסוף|קוד\s*איסוף|מספר\s*ארונית|מספר\s*מדף|קוד\s*אימות|החבילה\s+שלך\s+הגיעה\s+ל-?/i.test(text)) return { status: 'AvailableForPickup', subStatus: null };
  if (action === 'GTMS_DO_DEPART' || /out for delivery|courier is delivering|with delivery courier/i.test(text)) return { status: 'OutForDelivery', subStatus: null };
  if (/delivery (failed|unsuccessful)|recipient unavailable|delivery attempt failed/i.test(text)) return { status: 'DeliveryFailure', subStatus: null };
  if (/return(?:ed|ing)? to sender|customs clearance failed|shipment exception|abnormal/i.test(text)) return { status: 'Exception', subStatus: null };
  if (/shipment information received|shipping information received|label created|order information received/i.test(text)) return { status: 'InfoReceived', subStatus: null };
  return { status: 'InTransit', subStatus: cainiaoIsLocalEvent(detail, module) ? 'InTransit_Arrival' : null };
}

function cainiaoEvent(detail, module) {
  const timestamp = cainiaoEpoch(detail && detail.time);
  const state = cainiaoStatus(detail, module);
  const destination = String(module && module.destCountry || '').trim().toUpperCase();
  const local = cainiaoIsLocalEvent(detail, module);
  const rawLocation = String(
    detail && (detail.location || detail.address || detail.city || detail.cityName || detail.place) || ''
  ).trim();
  return {
    description: cainiaoDescription(detail) || String(module && module.statusDesc || '').trim() || 'Cainiao tracking update',
    location: rawLocation || null,
    time_utc: timestamp ? new Date(timestamp).toISOString() : null,
    time_iso: timestamp ? new Date(timestamp).toISOString() : null,
    stage: state.status,
    sub_status: state.subStatus,
    address: local && destination ? { country: destination } : {}
  };
}

function cainiaoModuleToTrackingEntry(module, trackingNumber, payload) {
  if (!module || typeof module !== 'object') return null;
  const details = Array.isArray(module.detailList) ? module.detailList.filter((item) => item && typeof item === 'object') : [];
  if (!details.length) return null;
  const events = details.map((detail) => cainiaoEvent(detail, module)).filter((event) => event.description || event.time_utc);
  events.sort((a, b) => (Date.parse(b.time_utc || '') || 0) - (Date.parse(a.time_utc || '') || 0));
  if (!events.length) return null;
  const latestDetail = details.slice().sort((a, b) => Number(b.time || 0) - Number(a.time || 0))[0] || details[0];
  const latestState = cainiaoStatus(latestDetail, module);
  return {
    number: normalizeTrackingNumber(module.mailNo || trackingNumber),
    carrier: null,
    source: 'cainiao',
    sync_status: 'Cainiao live fallback',
    track_info: {
      latest_status: { status: latestState.status, sub_status: latestState.subStatus },
      latest_event: events[0],
      tracking: {
        providers: [{
          provider: { name: 'Cainiao / AliExpress' },
          events
        }]
      }
    },
    cainiao: {
      originCountry: module.originCountry || null,
      destCountry: module.destCountry || null,
      status: module.status || null,
      statusDesc: module.statusDesc || null,
      mailNoSource: module.mailNoSource || null
    },
    source_payload: payload && typeof payload === 'object' ? { success: payload.success === true } : null
  };
}

async function getCainiaoTrackingEntry(trackingNumber) {
  if (!cainiaoFallbackEnabled()) return null;
  const number = normalizeTrackingNumber(trackingNumber);
  if (!number) return null;
  const url = new URL('https://global.cainiao.com/global/detail.json');
  url.searchParams.set('mailNos', number);
  url.searchParams.set('lang', 'en-US');
  url.searchParams.set('language', 'en-US');
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      accept: 'application/json, text/plain, */*',
      'accept-language': 'en-US,en;q=0.9',
      'user-agent': 'Mozilla/5.0 (compatible; VerSansShipping/1.0; +https://versans.com)',
      referer: `https://global.cainiao.com/newDetail.htm?mailNoList=${encodeURIComponent(number)}`
    },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) return null;
  let payload = null;
  try { payload = await response.json(); } catch (_) { return null; }
  const modules = payload && Array.isArray(payload.module) ? payload.module : [];
  const matching = modules.find((item) => normalizeTrackingNumber(item && item.mailNo) === number && Array.isArray(item.detailList) && item.detailList.length)
    || null;
  if (!matching) return null;
  return cainiaoModuleToTrackingEntry(matching, number, payload);
}

function verify17TrackSignature(rawBody, signature) {
  const key = env('VERSANS_17TRACK_API_KEY');
  const sign = String(signature || '').trim().toLowerCase();
  if (!key || !sign || !/^[a-f0-9]{64}$/.test(sign)) return false;
  const expected = crypto.createHash('sha256').update(String(rawBody) + '/' + key, 'utf8').digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(sign, 'hex'));
  } catch (_) {
    return false;
  }
}

function canonicalShipmentStatus(mainStatus, subStatus) {
  const main = String(mainStatus || '').trim();
  const sub = String(subStatus || '').trim();
  if (main === 'Delivered') return 'delivered';
  if (main === 'OutForDelivery') return 'out_for_delivery';
  if (main === 'AvailableForPickup') return 'ready_for_pickup';
  if (main === 'DeliveryFailure') return 'delivery_failed';
  if (main === 'Exception' || main === 'Expired') return 'exception';
  if (main === 'InfoReceived') return 'info_received';
  if (main === 'InTransit') {
    // Do not treat every customs event as arrival in Israel: export customs can
    // happen in the origin country. The customer-facing layer only advances to
    // the local-carrier stage on a destination-arrival/local event.
    if (sub === 'InTransit_Arrival') return 'arrived_country';
    return 'in_transit';
  }
  if (main === 'NotFound' || !main) return 'registered';
  return 'in_transit';
}

const STATUS_LABELS_HE = {
  registered: 'מספר המעקב נקלט',
  info_received: 'פרטי המשלוח התקבלו',
  in_transit: 'החבילה בדרך אליכם',
  arrived_country: 'החבילה מתקדמת לשלב המסירה',
  ready_for_pickup: 'החבילה מוכנה לאיסוף',
  out_for_delivery: 'החבילה יצאה למסירה',
  delivery_failed: 'ניסיון המסירה לא הושלם',
  delivered: 'החבילה נמסרה',
  exception: 'נדרש טיפול במשלוח'
};

function shipmentStatusLabel(status) {
  return STATUS_LABELS_HE[String(status || '')] || 'עדכון במשלוח';
}

function parseTimestamp(value) {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value > 1e12 ? Math.trunc(value) : Math.trunc(value * 1000);
  const time = Date.parse(String(value));
  return Number.isFinite(time) ? time : null;
}

function compact(value, max = 500) {
  const text = String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, max) : null;
}

function newestProviderEvent(trackInfo) {
  const tracking = trackInfo && trackInfo.tracking && typeof trackInfo.tracking === 'object' ? trackInfo.tracking : {};
  const providers = Array.isArray(tracking.providers) ? tracking.providers : [];
  const events = [];
  for (const provider of providers) {
    for (const event of Array.isArray(provider && provider.events) ? provider.events : []) {
      if (event && typeof event === 'object') events.push(event);
    }
  }
  events.sort((a, b) => (parseTimestamp(b.time_utc || b.time_iso) || 0) - (parseTimestamp(a.time_utc || a.time_iso) || 0));
  return events[0] || null;
}

// Parse both current v2.4 misc_info and historical root-level carrier fields.
function trackingDiagnosticsFromRaw(raw, carrierCode = null) {
  let entry;
  try { entry = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { entry = null; }
  entry = entry && typeof entry === 'object' ? entry : {};
  const info = entry.track_info || {};
  const misc = info.misc_info || {};
  const tracking = info.tracking || {};
  const providers = Array.isArray(tracking.providers) ? tracking.providers.filter(p => p && typeof p === 'object') : [];
  const code = normalizeCarrierCode(entry.carrier || carrierCode);
  const selected = (code && providers.find(p => normalizeCarrierCode(p.provider?.key) === code)) || providers[0] || {};
  const local = normalizeTrackingNumber(misc.local_number || entry.local_number);
  return {
    providerName: compact(selected.provider?.name, 160),
    carrierCode: code,
    providerEventCount: providers.reduce((sum, p) => sum + (Array.isArray(p.events) ? p.events.filter(e => e && typeof e === 'object').length : 0), 0),
    providerMainStatus: compact(info.latest_status?.status, 80),
    syncStatus: compact(selected.latest_sync_status || entry.sync_status || entry.syncStatus || info.sync_status || tracking.sync_status, 120),
    syncTime: parseTimestamp(selected.latest_sync_time),
    serviceType: compact(selected.service_type, 160),
    providerTip: typeof selected.provider_tips === 'string' ? compact(selected.provider_tips, 1000) : null,
    localTrackingNumber: /^[A-Za-z0-9-]{5,50}$/.test(local) ? local : null,
    localProvider: compact(misc.local_provider || entry.local_provider, 160),
    localCarrierCode: normalizeCarrierCode(misc.local_key || entry.local_key)
  };
}

function extractTrackingUpdate(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const trackInfo = entry.track_info && typeof entry.track_info === 'object' ? entry.track_info : {};
  const latestStatus = trackInfo.latest_status && typeof trackInfo.latest_status === 'object' ? trackInfo.latest_status : {};
  const candidateLatestEvent = trackInfo.latest_event && typeof trackInfo.latest_event === 'object' ? trackInfo.latest_event : null;
  const directLatestEvent = candidateLatestEvent && (candidateLatestEvent.description || candidateLatestEvent.description_translation?.description || candidateLatestEvent.time_utc || candidateLatestEvent.time_iso || candidateLatestEvent.location) ? candidateLatestEvent : null;
  const latestEvent = directLatestEvent || newestProviderEvent(trackInfo) || {};
  const metrics = trackInfo.time_metrics && typeof trackInfo.time_metrics === 'object' ? trackInfo.time_metrics : {};
  const eta = metrics.estimated_delivery_date && typeof metrics.estimated_delivery_date === 'object' ? metrics.estimated_delivery_date : {};
  const providerMainStatus = compact(latestStatus.status, 80);
  const providerSubStatus = compact(latestStatus.sub_status, 120);
  const mainStatus = compact((providerMainStatus && providerMainStatus !== 'NotFound') ? providerMainStatus : latestEvent.stage || providerMainStatus, 80);
  const subStatus = compact((providerMainStatus && providerMainStatus !== 'NotFound') ? providerSubStatus : latestEvent.sub_status || providerSubStatus, 120);
  const description = compact(
    latestEvent.description_translation && latestEvent.description_translation.description
      ? latestEvent.description_translation.description
      : latestEvent.description,
    700
  );
  const address = latestEvent.address && typeof latestEvent.address === 'object' ? latestEvent.address : {};
  const location = compact(latestEvent.location || [address.city, address.state, address.country].filter(Boolean).join(', '), 300);
  let status = canonicalShipmentStatus(mainStatus, subStatus);
  const eventText = [latestEvent.description, description, location].filter(Boolean).join(' ');
  if (status === 'delivered' && /^SF[0-9]+$/i.test(String(entry.number || '')) && /菜鸟仓|集运仓|consolidation warehouse|cainiao warehouse/i.test(eventText)) {
    status = 'in_transit';
  }
  return {
    trackingNumber: normalizeTrackingNumber(entry.number),
    carrierCode: normalizeCarrierCode(entry.carrier),
    status,
    providerStatus: mainStatus,
    subStatus,
    latestEvent: description,
    latestLocation: location,
    latestEventAt: parseTimestamp(latestEvent.time_utc || latestEvent.time_iso),
    estimatedDeliveryFrom: parseTimestamp(eta.from),
    estimatedDeliveryTo: parseTimestamp(eta.to),
    deliveredAt: status === 'delivered' ? (parseTimestamp(latestEvent.time_utc || latestEvent.time_iso) || Date.now()) : null,
    rawJson: JSON.stringify(entry).slice(0, 250000)
  };
}

// 17TRACK v2.4 returns the local/last-mile number under
// track_info.misc_info.local_number, not on the root tracking object.
// Only use this explicitly linked carrier identifier for automatic matching.
function verifiedTrackingAliases(entry) {
  if (!entry || typeof entry !== 'object') return [];
  const info = entry.track_info && typeof entry.track_info === 'object' ? entry.track_info : {};
  const misc = info.misc_info && typeof info.misc_info === 'object' ? info.misc_info : {};
  const origin = normalizeTrackingNumber(entry.number).toUpperCase();
  const local = normalizeTrackingNumber(misc.local_number).toUpperCase();
  if (!local || local === origin || !/^[A-Z0-9][A-Z0-9._-]{5,79}$/.test(local)) return [];
  return [local];
}

// Batch requests keep lookup fast when one local number must be identified
// among many orders. 17TRACK v2.4 accepts up to 40 items per gettrackinfo call.
function select17TrackBatchEntry(entries, trackingNumber) {
  const number = normalizeTrackingNumber(trackingNumber);
  const entry = bestTrackingEntry(entries.filter(row => normalizeTrackingNumber(row?.number) === number));
  return entryHasUsefulTracking(entry) ? entry : null;
}

async function get17TrackInfoBatch(shipments, optionsByShipment = null) {
  const entries = (Array.isArray(shipments) ? shipments : []).slice(0, 40)
    .filter(s => s && normalizeTrackingNumber(s.tracking_number))
    .map(s => {
      if (optionsByShipment && isAlibabaLogisticsNumber(s.tracking_number)) return trackingQueryItem(s.tracking_number, null, {skipCarrierInference:true});
      return trackingQueryItem(s.tracking_number, s.carrier_code, optionsByShipment?.get(String(s.id)) || {skipCarrierInference:false});
    });
  if (!entries.length) return [];
  const response = await trackRequest('gettrackinfo', entries);
  return response && response.data && Array.isArray(response.data.accepted)
    ? response.data.accepted.filter(row => row && typeof row === 'object')
    : [];
}

function extract17TrackUpdates(payload) {
  if (!payload || payload.event !== 'TRACKING_UPDATED') return [];
  const data = payload.data;
  const entries = Array.isArray(data)
    ? data
    : data && Array.isArray(data.accepted)
      ? data.accepted
      : data && typeof data === 'object'
        ? [data]
        : [];
  return entries.map(extractTrackingUpdate).filter((item) => item && item.trackingNumber);
}

function shouldNotifyStatus(status) {
  return NOTIFY_STATUSES.has(String(status || ''));
}

function normalizeWhatsAppPhone(value) {
  let phone = String(value || '').trim().replace(/[^\d+]/g, '');
  if (phone.startsWith('00')) phone = '+' + phone.slice(2);
  if (/^0\d{8,9}$/.test(phone)) phone = '+972' + phone.slice(1);
  if (/^972\d{8,9}$/.test(phone)) phone = '+' + phone;
  if (!/^\+\d{9,15}$/.test(phone)) return '';
  return phone.slice(1);
}

function isWhatsAppConfigured(audience = 'customer') {
  const token = env('VERSANS_WHATSAPP_ACCESS_TOKEN');
  const phoneId = env('VERSANS_WHATSAPP_PHONE_NUMBER_ID');
  if (!token || !phoneId) return false;
  if (audience === 'admin') return Boolean(normalizeWhatsAppPhone(env('VERSANS_ADMIN_WHATSAPP')) && env('VERSANS_WHATSAPP_ADMIN_TEMPLATE'));
  return Boolean(env('VERSANS_WHATSAPP_PICKUP_TEMPLATE') || env('VERSANS_WHATSAPP_SHIPPING_TEMPLATE'));
}

function whatsappConfig() {
  return {
    token: env('VERSANS_WHATSAPP_ACCESS_TOKEN'),
    phoneNumberId: env('VERSANS_WHATSAPP_PHONE_NUMBER_ID'),
    apiVersion: env('VERSANS_WHATSAPP_API_VERSION', 'v26.0'),
    customerTemplate: env('VERSANS_WHATSAPP_PICKUP_TEMPLATE') || env('VERSANS_WHATSAPP_SHIPPING_TEMPLATE'),
    adminTemplate: env('VERSANS_WHATSAPP_ADMIN_TEMPLATE'),
    language: env('VERSANS_WHATSAPP_TEMPLATE_LANG', 'he'),
    adminPhone: normalizeWhatsAppPhone(env('VERSANS_ADMIN_WHATSAPP'))
  };
}

async function metaSend(payload) {
  const cfg = whatsappConfig();
  if (!cfg.token || !cfg.phoneNumberId) {
    const error = new Error('whatsapp_not_configured');
    error.code = 'whatsapp_not_configured';
    throw error;
  }
  const response = await fetch(`https://graph.facebook.com/${encodeURIComponent(cfg.apiVersion)}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000)
  });
  let body = null;
  try { body = await response.json(); } catch (_) { body = null; }
  if (!response.ok) {
    const error = new Error((body && body.error && body.error.message) || `whatsapp_http_${response.status}`);
    error.status = response.status;
    error.payload = body;
    throw error;
  }
  return { id: body && body.messages && body.messages[0] ? body.messages[0].id : null, body };
}

function templatePayload(to, templateName, language, parameters) {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: {
      name: templateName,
      language: { code: language },
      components: [{
        type: 'body',
        parameters: parameters.map((value) => ({ type: 'text', text: String(value == null ? '' : value).slice(0, 1000) }))
      }]
    }
  };
}

async function sendCustomerShippingWhatsApp({ phone, firstName, orderRef, statusLabel, trackingUrl }) {
  const cfg = whatsappConfig();
  const to = normalizeWhatsAppPhone(phone);
  if (!to || !cfg.customerTemplate) {
    const error = new Error(!to ? 'invalid_whatsapp_phone' : 'whatsapp_shipping_template_not_configured');
    error.code = error.message;
    throw error;
  }
  // Customer pickup template parameters: 1 name, 2 VerSans order number, 3 shipment status, 4 VerSans tracking URL.
  return metaSend(templatePayload(to, cfg.customerTemplate, cfg.language, [
    firstName || 'לקוח/ה',
    orderRef,
    statusLabel,
    trackingUrl
  ]));
}

async function sendAdminShippingWhatsApp({ orderRef, statusLabel, trackingNumber, itemSummary }) {
  const cfg = whatsappConfig();
  if (!cfg.adminPhone || !cfg.adminTemplate) {
    const error = new Error(!cfg.adminPhone ? 'admin_whatsapp_not_configured' : 'whatsapp_admin_template_not_configured');
    error.code = error.message;
    throw error;
  }
  return metaSend(templatePayload(cfg.adminPhone, cfg.adminTemplate, cfg.language, [orderRef, statusLabel, trackingNumber, itemSummary || 'חבילה']));
}

module.exports = {
  normalizeTrackingNumber,
  normalizeCarrierCode,
  is17TrackConfigured,
  is17TrackRateLimited,
  get17TrackCooldownUntil,
  register17Track,
  stop17Track,
  get17TrackInfo,
  get17TrackRealTimeInfo,
  lookup17TrackNumber,
  trackingDiagnosticsFromRaw,
  get17TrackInfoBatch,
  select17TrackBatchEntry,
  verifiedTrackingAliases,
  getCainiaoTrackingEntry,
  verify17TrackSignature,
  canonicalShipmentStatus,
  shipmentStatusLabel,
  extractTrackingUpdate,
  extract17TrackUpdates,
  shouldNotifyStatus,
  normalizeWhatsAppPhone,
  isWhatsAppConfigured,
  sendCustomerShippingWhatsApp,
  sendAdminShippingWhatsApp
};
