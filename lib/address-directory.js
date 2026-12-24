'use strict';

// Population and Immigration Authority, continuously updated public CKAN data.
// https://data.gov.il/he/datasets/population_authority/citiesandsettelments
// https://data.gov.il/he/datasets/population_authority/321
const API = 'https://data.gov.il/api/3/action/datastore_search';
const CITY_RESOURCE = '5c78e9fa-c2e2-4771-93ff-7f400a12f7ba';
const STREET_RESOURCE = '9ad3862c-8391-4b2f-84a4-2d4c68625f4b';
const DAY = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;

function clean(value, max = 160) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
}
function cityId(value) {
  const raw = String(value == null ? '' : value).trim();
  return /^\d{1,5}$/.test(raw) && Number(raw) > 0 ? String(Number(raw)) : '';
}

function createAddressDirectory({fetchImpl = globalThis.fetch, now = Date.now, ttlMs = DAY, minCities = 1000} = {}) {
  const cache = new Map();
  let active = 0;

  // Fetch fixed public fields from a fixed trusted host. Never forward free-text
  // input, customer names, house numbers, or any other checkout information.
  async function fetchRows(resource, filter, columns) {
    const rows = [];
    let offset = 0;
    for (let page = 0; page < 20; page++) {
      const url = new URL(API);
      url.searchParams.set('resource_id', resource);
      url.searchParams.set('limit', String(PAGE_SIZE));
      url.searchParams.set('offset', String(offset));
      url.searchParams.set('sort', '_id asc');
      url.searchParams.set('fields', ['_id', ...columns].join(','));
      if (filter) url.searchParams.set('filters', JSON.stringify(filter));
      const response = await fetchImpl(url, {
        headers: {Accept: 'application/json'},
        redirect: 'follow',
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw Error('address_source_http');
      const payload = await response.json();
      const result = payload && payload.result;
      if (!payload || payload.success !== true || !result || !Array.isArray(result.records)) throw Error('address_source_invalid');
      const part = result.records;
      const total = result.total === null || result.total === undefined || result.total === "" ? NaN : Number(result.total);
      rows.push(...part);
      offset += part.length;
      // Follow pagination even when CKAN limits a page to fewer than requested.
      if (!part.length) {
        if (Number.isFinite(total) && total > offset && !result.total_was_estimated) throw Error('address_source_incomplete');
        return rows;
      }
      if (Number.isFinite(total) && offset >= total && !result.total_was_estimated) return rows;
      // With an unknown/estimated total, keep fetching until an empty page.
      // A server-side page cap can be smaller than the requested limit.
    }
    throw Error('address_source_page_limit');
  }

  // Cache every valid locality list and up to 256 recently requested cities.
  // Concurrent lookups coalesce; transient errors keep the last good dataset.
  // This also bounds public requests and memory even under heavy traffic.
  async function cached(key, load) {
    let entry = cache.get(key);
    if (entry) {
      if (key !== 'cities') { cache.delete(key); cache.set(key, entry); }
      if (entry.data && now() - entry.time < ttlMs) return entry.data;
      if (entry.pending) return entry.data || entry.pending;
      if (entry.retryAt > now()) {
        if (entry.data) return entry.data;
        throw Error('address_source_temporarily_unavailable');
      }
    } else {
      if (cache.size >= 257) {
        for (const [oldKey, oldEntry] of cache) {
          if (oldKey !== 'cities' && !oldEntry.pending) { cache.delete(oldKey); break; }
        }
        if (cache.size >= 257) throw Error('address_source_busy');
      }
      entry = {data: null, time: 0, retryAt: 0, pending: null};
      cache.set(key, entry);
    }
    if (active >= 6) {
      if (entry.data) return entry.data;
      throw Error('address_source_busy');
    }
    active++;
    entry.pending = Promise.resolve().then(load).then(data => {
      entry.data = data;
      entry.time = now();
      entry.retryAt = 0;
      return data;
    }).catch(error => {
      entry.retryAt = now() + 30000;
      if (entry.data) return entry.data;
      throw error;
    }).finally(() => { active--; entry.pending = null; });
    return entry.pending;
  }

  function cities() {
    return cached('cities', async () => {
      const rows = await fetchRows(CITY_RESOURCE, null, ['סמל_ישוב','שם_ישוב','שם_ישוב_לועזי','שם_נפה']);
      const byId = new Map();
      for (const row of rows) {
        const id = cityId(row['סמל_ישוב']);
        const name = clean(row['שם_ישוב']);
        if (!id || !name || byId.has(id)) continue;
        const item = {id, name};
        const latin = clean(row['שם_ישוב_לועזי']);
        const district = clean(row['שם_נפה']);
        if (latin) item.latin = latin;
        if (district) item.district = district;
        byId.set(id,item);
      }
      if (byId.size < minCities) throw Error('address_city_dataset_incomplete');
      return [...byId.values()].sort((a,b) => a.name.localeCompare(b.name,'he'));
    });
  }

  async function streets(value) {
    const id = cityId(value);
    if (!id) return null;
    const list = await cities();
    const city = list.find(item => item.id === id);
    if (!city) return null;
    return cached('streets:' + id, async () => {
      const rows = await fetchRows(STREET_RESOURCE, {'סמל_ישוב': Number(id)}, ['סמל_ישוב','סמל_רחוב','שם_רחוב']);
      const records = new Map();
      for (const row of rows) {
        if (cityId(row['סמל_ישוב']) !== id) throw Error('address_source_wrong_city');
        const name = clean(row['שם_רחוב']);
        const streetCode = String(row['סמל_רחוב'] ?? '').trim();
        // 9000 is a locality/unnamed-address record rather than a named street.
        if (!name || streetCode === '9000' || records.has(name)) continue;
        records.set(name, {name});
      }
      return [...records.values()].sort((a,b) => a.name.localeCompare(b.name,'he'));
    });
  }
  return {cities, streets};
}
module.exports = {createAddressDirectory, CITY_RESOURCE, STREET_RESOURCE};
