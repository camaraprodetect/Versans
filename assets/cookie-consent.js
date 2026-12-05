(function(){
 'use strict';
 if(window.VERSANS_COOKIE_CONSENT)return;
 var KEY='versans_cookie_consent_v1', panel, toggle, analytics, promos, settings, opened=false, previous;
 function read(){try{var m=document.cookie.match(/(?:^|;\s*)versans_cookie_consent_v1=(v1-[01][01])(?:;|$)/);return m?m[1]:null;}catch(e){return null;}}
 function allowed(category){var v=read();return category==='essential'||!!v&&(category==='analytics'?v[3]==='1':category==='promotions'?v[4]==='1':false);}
 function announce(){var value=read();if(value===previous)return;previous=value;window.dispatchEvent(new CustomEvent('versans:cookie-consent',{detail:{analytics:allowed('analytics'),promotions:allowed('promotions')}}));}
 function clearPromo(){try{for(var i=sessionStorage.length-1;i>=0;i--){var k=sessionStorage.key(i);if(k==='versans-video-promos-20261013-v2'||k.indexOf('vs-managed-popup-seen-')===0)sessionStorage.removeItem(k);}}catch(e){}}
 function save(a,p){try{document.cookie=KEY+'=v1-'+(a?'1':'0')+(p?'1':'0')+'; Path=/; Max-Age=15552000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch(e){}if(!p)clearPromo();opened=false;panel.hidden=true;settings.hidden=true;toggle.setAttribute('aria-expanded','false');announce();if(read()===null){toggle.textContent='הגדרות עוגיות (לא נשמרו)';}else toggle.textContent='הגדרות עוגיות';if(panel.contains(document.activeElement))toggle.focus({preventScroll:true});}
 function open(expanded){opened=true;panel.hidden=false;settings.hidden=!expanded;analytics.checked=allowed('analytics');promos.checked=allowed('promotions');toggle.setAttribute('aria-expanded','true');panel.querySelector('[data-cookie-action=settings]').setAttribute('aria-expanded',String(expanded));if(expanded)panel.querySelector('h2').focus({preventScroll:true});}
 window.VERSANS_COOKIE_CONSENT={allows:allowed,open:function(){if(panel)open(true);}};
 previous=read();
 function mount(){if(panel)return;
  panel=document.createElement('section');panel.id='vs-cookie-panel';panel.className='vs-cookie-panel';panel.dir='rtl';panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','vs-cookie-title');panel.hidden=true;
  panel.innerHTML='<h2 id="vs-cookie-title" tabindex="-1">הפרטיות שלך חשובה לנו</h2><p>אנחנו משתמשים בעוגיות ובאחסון מקומי לתפעול החנות. באפשרותך לבחור אם לאפשר גם מדידת שימוש והצעות מותאמות באתר. <a href="/policies#privacy">מדיניות פרטיות</a></p><div id="vs-cookie-options" hidden><label><input type="checkbox" checked disabled> חיוניות – סל, התחברות והזמנות</label><label><input id="vs-cookie-analytics" type="checkbox"> אנליטיקה – מדידת כניסות ופעילות מוצרים</label><label><input id="vs-cookie-promos" type="checkbox"> הצעות ומבצעים – התאמת חלוניות ומניעת חזרות</label><button type="button" data-cookie-action="save">שמירת העדפות</button></div><div class="vs-cookie-actions"><button type="button" data-cookie-action="accept">אישור הכל</button><button type="button" data-cookie-action="reject">דחיית הלא חיוניות</button><button type="button" data-cookie-action="settings" aria-controls="vs-cookie-options" aria-expanded="false">התאמה אישית</button></div>';
  settings=panel.querySelector('#vs-cookie-options');analytics=panel.querySelector('#vs-cookie-analytics');promos=panel.querySelector('#vs-cookie-promos');
  toggle=document.createElement('button');toggle.type='button';toggle.className='vs-cookie-settings-link';toggle.textContent='הגדרות עוגיות';toggle.setAttribute('aria-controls',panel.id);toggle.setAttribute('aria-expanded','false');toggle.addEventListener('click',function(){if(opened&&read()){panel.hidden=true;opened=false;toggle.setAttribute('aria-expanded','false');}else open(true);});
  var footer=document.querySelector('footer');(footer||document.body).appendChild(toggle);document.body.appendChild(panel);
  panel.addEventListener('click',function(e){var b=e.target.closest('[data-cookie-action]');if(!b)return;var action=b.dataset.cookieAction;if(action==='accept')save(true,true);if(action==='reject')save(false,false);if(action==='save')save(analytics.checked,promos.checked);if(action==='settings'){settings.hidden=!settings.hidden;b.setAttribute('aria-expanded',String(!settings.hidden));}});
  if(!read()){clearPromo();open(false);}else if(!allowed('promotions'))clearPromo();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 function sync(){if(!allowed('promotions'))clearPromo();announce();if(panel&&!read()&&!opened)open(false);}
 window.addEventListener('pageshow',sync);window.addEventListener('focus',sync);
})();
