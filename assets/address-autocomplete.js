(function (root) {
  'use strict';
  // Match locally: no typed address or customer information leaves this page.
  var finals = {'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
  function normalize(value) {
    return String(value || '').normalize('NFKC').toLowerCase()
      .replace(/[\u0591-\u05bd\u05bf\u05c1-\u05c2\u05c4-\u05c5\u05c7]/g,'')
      .replace(/[ךםןףץ]/g, function (c) { return finals[c]; })
      .replace(/['"׳״‘’“”]/g,'')
      .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  }
  function compact(value) { return normalize(value).replace(/\s/g,''); }
  var commonCities = ['ירושלים','תל אביב יפו','חיפה','ראשון לציון','פתח תקווה','אשדוד','נתניה','באר שבע','בני ברק','חולון','רמת גן','אשקלון','רחובות','בית שמש','הרצליה','כפר סבא','חדרה','מודיעין מכבים רעות','רעננה','ראש העין','לוד','רמלה','נהריה','עפולה','אילת','קריית גת','קריית מוצקין','קריית ביאליק','קריית אתא','קריית ים','קריית אונו','גבעתיים','הוד השרון','יבנה','נס ציונה','אור יהודה','באר יעקב','רמת השרון'];
  var priority = new Map(commonCities.map(function (name, index) { return [compact(name), index]; }));
  var cityAliases = {
    'תל אביב יפו':['תל אביב','תא','ת"א','יפו','Tel Aviv','Jaffa'],
    'ראשון לציון':['ראשלצ','ראשל"צ','רשלצ','ראשון','Rishon LeZion','Rishon LeTsiyon'],
    'פתח תקווה':['פת','פ"ת','Petah Tikva','Petach Tikva'],
    'מודיעין מכבים רעות':['מודיעין','מכבים','רעות','Modiin'],
    'באר שבע':['בש','ב"ש','Beer Sheva','Beersheba'],
    'קריית גת':['קרית גת'], 'קריית שמונה':['קרית שמונה'],
    'קריית ביאליק':['קרית ביאליק'], 'קריית אונו':['קרית אונו'],
    'קריית אתא':['קרית אתא'], 'קריית ים':['קרית ים'],
    'קריית מוצקין':['קרית מוצקין'], 'קריית טבעון':['קרית טבעון']
  };
  var aliasMap = new Map(Object.keys(cityAliases).map(function (key) { return [compact(key),cityAliases[key]]; }));
  function aliases(item, type) {
    var values = [item.name];
    if (type === 'city') {
      if (item.latin) values.push(item.latin);
      var canonical = compact(item.name);
      values = values.concat(aliasMap.get(canonical) || []);
      // Both accepted spellings of קריית/קרית and other harmless spacing.
      if (item.name.indexOf('קרית') !== -1) values.push(item.name.replace('קרית','קריית'));
      if (item.name.indexOf('קריית') !== -1) values.push(item.name.replace('קריית','קרית'));
    } else {
      // Street records sometimes list a person's surname first.
      if (normalize(item.name).split(' ').length === 2) values.push(item.name.split(/\s+/).reverse().join(' '));
    }
    return values;
  }

  function tokenPrefix(text, query) {
    var words = text.split(' '), parts = query.split(' ');
    var used = new Set();
    return parts.every(function (part) {
      var idx = words.findIndex(function (w,i) { return !used.has(i) && w.indexOf(part) === 0; });
      if (idx < 0) return false;
      used.add(idx); return true;
    });
  }
  function matchScore(text, q) {
    var key = normalize(text), flat = key.replace(/\s/g,''), query = q.replace(/\s/g,'');
    if (!key || !query) return Infinity;
    if (key === q || flat === query) return 0;
    if (key.indexOf(q) === 0 || flat.indexOf(query) === 0) return 1;
    if (tokenPrefix(key,q)) return 2;
    if (key.includes(q) || flat.includes(query)) return 3;
    return Infinity;
  }
  function rank(items, value, type) {
    var query = normalize(value);
    if (!Array.isArray(items) || !query) return [];
    return items.map(function (item) {
      var names = aliases(item,type);
      var score = Math.min.apply(null,names.map(function (name,i) {
        var s = matchScore(name,query);
        return s + (i ? .15 : 0);
      }));
      var key = compact(item.name);
      return {item:item, score:score, priority:type === 'city' && priority.has(key) ? priority.get(key) : 1000};
    }).filter(function (row) { return Number.isFinite(row.score); })
      .sort(function (a,b) {
        // Exact/prefix/word matches first; major cities before obscure matches
        // in the same relevance tier. All other matches remain scrollable.
        return Math.floor(a.score)-Math.floor(b.score) || a.priority-b.priority || a.score-b.score || a.item.name.localeCompare(b.item.name,'he');
      }).map(function (row) { return row.item; });
  }
  function resolveCity(items, value) {
    var query = compact(value);
    if (!query) return null;
    var exact = items.filter(function (item) { return compact(item.name) === query; });
    if (exact.length === 1) return exact[0];
    if (exact.length > 1) return null;
    var alternate = items.filter(function (item) {
      return aliases(item,'city').some(function (name) { return compact(name) === query; });
    });
    return alternate.length === 1 ? alternate[0] : null;
  }
  // Export pure search helpers to the regression tests without a DOM.
  if (typeof module === 'object' && module.exports) {
    module.exports = {normalize:normalize, rank:rank, resolveCity:resolveCity};
    return;
  }
  var doc = root.document;
  if (!doc || root.__VERSANS_ADDRESS_AUTOCOMPLETE__) return;
  root.__VERSANS_ADDRESS_AUTOCOMPLETE__ = true;
  var form = doc.getElementById('coForm');
  var cityInput = doc.getElementById('f_city');
  var streetInput = doc.getElementById('f_street');
  if (!form || !cityInput || !streetInput || !form.contains(cityInput) || !form.contains(streetInput)) return;

  var cityList = null, cityRequest = null, retryAfter = 0;
  var streetCache = new Map(), streetRequests = new Map(), streetRetry = new Map();
  function getList(url) {
    return root.fetch(url, {credentials:'same-origin',headers:{Accept:'application/json'}})
      .then(function (response) { if (!response.ok) throw Error('address_directory_unavailable'); return response.json(); })
      .then(function (payload) {
        if (!payload || payload.ok !== true || !Array.isArray(payload.items)) throw Error('address_directory_invalid');
        return payload.items.filter(function (item) { return item && typeof item.name === 'string' && item.name.trim(); });
      });
  }
  function getCities() {
    if (cityList) return Promise.resolve(cityList);
    if (cityRequest) return cityRequest;
    if (Date.now() < retryAfter) return Promise.reject(Error('address_retry'));
    cityRequest = getList('/api/address-directory/cities').then(function (items) {
      cityList = items.filter(function (item) { return /^\d{1,5}$/.test(String(item.id)); });
      return cityList;
    }).catch(function (err) { retryAfter = Date.now() + 10000; throw err; })
      .finally(function () { cityRequest = null; });
    return cityRequest;
  }
  function getStreets(city) {
    var key = String(city.id);
    if (streetCache.has(key)) return Promise.resolve(streetCache.get(key));
    if (streetRequests.has(key)) return streetRequests.get(key);
    if (Date.now() < (streetRetry.get(key) || 0)) return Promise.reject(Error('address_retry'));
    var request = getList('/api/address-directory/streets?city=' + encodeURIComponent(key))
      .then(function (items) { streetCache.set(key,items); return items; })
      .catch(function (err) { streetRetry.set(key,Date.now()+10000); throw err; })
      .finally(function () { streetRequests.delete(key); });
    streetRequests.set(key,request);
    return request;
  }

  var selectedCity = null, selectedStreet = null;
  function currentCity(list) {
    if (selectedCity && compact(selectedCity.name) === compact(cityInput.value)) return selectedCity;
    return resolveCity(list,cityInput.value);
  }
  function setCity(city) {
    var changed = selectedStreet && selectedStreet.cityId !== city.id;
    // Only remove a previously selected street that belongs to a different
    // city; never erase manual/autofilled address text.
    if (changed && streetInput.value === selectedStreet.name) {
      streetInput.value = '';
      selectedStreet = null;
      streetInput.dispatchEvent(new Event('input',{bubbles:true}));
      streetInput.dispatchEvent(new Event('change',{bubbles:true}));
    }
    selectedCity = city;
    getStreets(city).catch(function () {});
  }

  function localized(he,en) { return doc.documentElement.lang === 'en' ? en : he; }
  function fieldCombo(input, type, load, onSelect) {
    var wrapper = doc.createElement('div');
    wrapper.className = 'vs-address-input';
    input.parentNode.insertBefore(wrapper,input);
    wrapper.appendChild(input);
    input.setAttribute('role','combobox');
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-expanded','false');
    var dropdown = doc.createElement('div');
    dropdown.className = 'vs-address-dropdown';
    dropdown.hidden = true;
    var options = doc.createElement('div');
    options.className = 'vs-address-list';
    options.id = input.id + '_suggestions';
    options.setAttribute('role','listbox');
    options.setAttribute('aria-label',type === 'city' ? localized('יישובים','Localities') : localized('רחובות','Streets'));
    input.setAttribute('aria-controls',options.id);
    var status = doc.createElement('p');
    status.className = 'vs-address-status';
    status.setAttribute('role','status');
    status.hidden = true;
    dropdown.appendChild(options);
    dropdown.appendChild(status);
    wrapper.appendChild(dropdown);

    var rows = [], active = -1, revision = 0, committing = false, composing = false, pointer = false;
    function close() {
      revision++;
      dropdown.hidden = true;
      wrapper.classList.remove('is-open');
      input.setAttribute('aria-expanded','false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    }
    function open() {
      dropdown.hidden = false;
      wrapper.classList.add('is-open');
      input.setAttribute('aria-expanded','true');
    }
    function message(text) {
      rows = []; active = -1;
      options.replaceChildren();
      options.hidden = true;
      status.hidden = false;
      status.textContent = text;
      input.removeAttribute('aria-activedescendant');
      open();
    }
    function render(items) {
      rows = items;
      active = -1;
      input.removeAttribute('aria-activedescendant');
      options.replaceChildren();
      options.scrollTop = 0;
      status.hidden = true;
      options.hidden = false;
      var names = new Map();
      rows.forEach(function (item) { names.set(item.name,(names.get(item.name)||0)+1); });
      var fragment = doc.createDocumentFragment();
      rows.forEach(function (item,i) {
        var node = doc.createElement('div');
        node.className = 'vs-address-option';
        node.id = options.id + '_' + i;
        node.setAttribute('role','option');
        node.setAttribute('aria-selected','false');
        node.dataset.addressIndex = String(i);
        // Always render untrusted government records as plain text.
        var label = doc.createElement('span');
        label.textContent = item.name;
        node.appendChild(label);
        if (type === 'city' && names.get(item.name)>1 && item.district) {
          var extra = doc.createElement('small');
          extra.textContent = item.district;
          node.appendChild(extra);
        }
        fragment.appendChild(node);
      });
      options.appendChild(fragment);
      open();
    }
    function setActive(index) {
      if (!rows.length) return;
      active = Math.max(0,Math.min(index,rows.length-1));
      Array.from(options.children).forEach(function (el,i) {
        el.setAttribute('aria-selected',i === active ? 'true' : 'false');
      });
      var node = options.children[active];
      input.setAttribute('aria-activedescendant',node.id);
      // Scroll just the suggestion list, not the entire checkout panel.
      var top = node.offsetTop, bottom = top + node.offsetHeight;
      if (top < options.scrollTop) options.scrollTop = top;
      else if (bottom > options.scrollTop + options.clientHeight) options.scrollTop = bottom-options.clientHeight;
    }
    function choose(index) {
      var item = rows[index];
      if (!item) return;
      committing = true;
      input.value = item.name;
      onSelect(item);
      close();
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      committing = false;
    }
    async function refresh() {
      var token = ++revision, query = input.value.trim();
      if (!query || composing || input.disabled) { close(); return; }
      if (doc.activeElement !== input) return;
      message(localized('טוען הצעות…','Loading suggestions…'));
      try {
        var data = await load();
        if (token !== revision || doc.activeElement !== input || input.value.trim() !== query) return;
        if (data === null) {
          message(localized('בחרו יישוב קודם, או הזינו רחוב ידנית.','Choose a locality first, or enter your street manually.'));
          return;
        }
        var matches = rank(data,query,type);
        if (matches.length) render(matches);
        else message(localized('אין התאמה – ניתן להמשיך להקליד ידנית.','No match — you can enter the address manually.'));
      } catch (_) {
        if (token === revision && doc.activeElement === input) {
          message(localized('ההצעות אינן זמינות כרגע. ניתן להזין את הכתובת ידנית.','Suggestions are temporarily unavailable. You can enter the address manually.'));
        }
      }
    }
    input.addEventListener('input',function () { if (!committing && !composing) refresh(); });
    input.addEventListener('focus',function () { if (!committing) refresh(); });
    input.addEventListener('compositionstart',function () { composing = true; close(); });
    input.addEventListener('compositionend',function () { composing = false; refresh(); });
    input.addEventListener('keydown',function (event) {
      if (event.isComposing || composing) return;
      if (event.key === 'Escape' && !dropdown.hidden) {
        event.preventDefault(); event.stopPropagation(); close(); return;
      }
      if (event.key === 'Tab') { close(); return; }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (dropdown.hidden) { if (input.value.trim()) { event.preventDefault(); refresh(); } return; }
        if (!rows.length) return;
        event.preventDefault();
        setActive(event.key === 'ArrowDown' ? active+1 : (active < 0 ? rows.length-1 : active-1));
      } else if (event.key === 'Enter' && !dropdown.hidden && rows.length) {
        event.preventDefault(); event.stopPropagation();
        choose(active < 0 ? 0 : active);
      }
    });
    options.addEventListener('pointerdown',function (event) {
      pointer = true;
      if (event.pointerType === 'mouse') event.preventDefault();
    });
    function release() {
      root.setTimeout(function () {
        // A touch scroll can temporarily move focus away from the input.
        // Keep the list open for subsequent taps; outside taps close it.
        pointer = false;
      },250);
    }
    options.addEventListener('pointerup',release);
    options.addEventListener('pointercancel',release);
    options.addEventListener('click',function (event) {
      var node = event.target.closest('[data-address-index]');
      if (node && options.contains(node)) {
        event.preventDefault();
        choose(Number(node.dataset.addressIndex));
      }
      pointer = false;
    });
    input.addEventListener('blur',function () {
      root.setTimeout(function () { if (!pointer && doc.activeElement !== input) close(); },140);
    });
    doc.addEventListener('pointerdown',function (event) {
      if (!wrapper.contains(event.target)) close();
    });
    return {close:close, refresh:refresh};
  }

  var streetCombo;
  var cityCombo = fieldCombo(cityInput,'city',getCities,function (item) {
    setCity(item);
    if (streetCombo) streetCombo.close();
  });
  streetCombo = fieldCombo(streetInput,'street',function () {
    return getCities().then(function (list) {
      var city = currentCity(list);
      if (!city) return null;
      setCity(city);
      return getStreets(city);
    });
  },function (item) {
    if (selectedCity) selectedStreet = {cityId:selectedCity.id,name:item.name};
  });
  cityInput.addEventListener('input',function () {
    // Cancel in-flight street results immediately when the locality changes.
    if (selectedCity && compact(selectedCity.name) !== compact(cityInput.value)) selectedCity = null;
    streetCombo.close();
  });
  cityInput.addEventListener('change',function () {
    var value = cityInput.value;
    getCities().then(function (list) {
      if (cityInput.value !== value) return;
      var city = currentCity(list);
      if (city) setCity(city);
    }).catch(function () {});
  });
  streetInput.addEventListener('input',function () {
    if (selectedStreet && selectedStreet.name !== streetInput.value) selectedStreet = null;
  });
  form.addEventListener('reset',function () {
    selectedCity = null;
    selectedStreet = null;
    cityCombo.close();
    streetCombo.close();
  });
  form.addEventListener('submit',function () { cityCombo.close(); streetCombo.close(); });
  var overlay = doc.getElementById('coOverlay');
  function onCheckout() {
    if (overlay && overlay.classList.contains('is-open')) getCities().catch(function () {});
    else { cityCombo.close(); streetCombo.close(); }
  }
  if (overlay && root.MutationObserver) {
    new root.MutationObserver(onCheckout).observe(overlay,{attributes:true,attributeFilter:['class']});
    onCheckout();
  }
})(typeof window !== 'undefined' ? window : globalThis);
