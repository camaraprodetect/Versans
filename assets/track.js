(function(){
  'use strict';
  var form=document.getElementById('trackingForm');
  var orderInput=document.getElementById('orderRef');
  var submit=document.getElementById('trackSubmit');
  var errorBox=document.getElementById('trackError');
  var result=document.getElementById('trackingResult');

  var query=new URLSearchParams(window.location.search);
  var initialOrder=String(query.get('order')||'').trim();
  if(initialOrder) orderInput.value=initialOrder;

  function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
  function fmtDate(value){if(!value)return '';try{return new Intl.DateTimeFormat('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'medium',timeStyle:'short'}).format(new Date(Number(value)))}catch(_){return ''}}

  var STEPS=[
    {key:'preparing',label:'ההזמנה בהכנה',short:'בהכנה'},
    {key:'carrier',label:'ההזמנה בחברת השילוח',short:'בחברת השילוח'},
    {key:'delivered',label:'ההזמנה הגיעה',short:'הגיעה'}
  ];

  function stageIndex(key){var idx=STEPS.findIndex(function(step){return step.key===key});return idx<0?0:idx}

  function render(data){
    result.replaceChildren();result.hidden=false;
    var current=stageIndex(data.status);

    var summary=el('article','track-status-card is-'+data.status);
    var top=el('div','track-status-card__top');
    var title=el('div');
    title.appendChild(el('span','track-status-card__eyebrow','סטטוס ההזמנה'));
    title.appendChild(el('h2','',data.statusLabel||'ההזמנה בהכנה'));
    top.appendChild(title);
    top.appendChild(el('span','track-status-card__order',(/^VS-[0-9]+$/.test(data.parentOrderRef||'') ? data.parentOrderRef : data.orderRef)||orderInput.value.trim()));
    summary.appendChild(top);
    summary.appendChild(el('p','track-status-card__description',data.description||''));

    if(data.detail||data.location||data.updatedAt){
      var live=el('div','track-live-update');
      if(data.detail){var a=el('div');a.appendChild(el('span','','עדכון נוכחי'));a.appendChild(el('strong','',data.detail));live.appendChild(a)}
      if(data.location){var b=el('div');b.appendChild(el('span','','מיקום אחרון'));b.appendChild(el('strong','',data.location));live.appendChild(b)}
      if(data.updatedAt){var c=el('div');c.appendChild(el('span','','עודכן'));c.appendChild(el('strong','',fmtDate(data.updatedAt)));live.appendChild(c)}
      summary.appendChild(live);
    }

    var progress=el('div','track-progress');
    STEPS.forEach(function(step,index){
      var item=el('div','track-progress__step'+(index<current?' is-done':'')+(index===current?' is-current':''));
      var dot=el('span','track-progress__dot',index<current?'✓':String(index+1));
      item.appendChild(dot);
      var copy=el('div');copy.appendChild(el('strong','',step.short));copy.appendChild(el('small','',step.label));item.appendChild(copy);
      progress.appendChild(item);
    });
    summary.appendChild(progress);
    result.appendChild(summary);

    // Carrier delivery to a depot is NOT sufficient. Ask the customer to confirm
    // physical receipt, with the same order-phone check used for pickup details.
    if (!data.itemSpecific) {
      var receipt=el('section','track-receipt-confirm');
      receipt.appendChild(el('h3','','קיבלת את כל הפריטים בהזמנה?'));
      if(data.receiptConfirmedAt){
        receipt.appendChild(el('p','','אישרת שקיבלת את ההזמנה בתאריך '+fmtDate(data.receiptConfirmedAt)+'. תודה!'));
      }else{
        receipt.appendChild(el('p','','רק לאחר שהחבילה נמצאת בידיך, ניתן לאשר קבלה. לא לאשר רק כי המשלוח הגיע לנקודת איסוף.'));
        var box=el('div','track-receipt-confirm__row');
        var phone=el('input');phone.type='tel';phone.placeholder='מספר הטלפון של ההזמנה';phone.autocomplete='tel';phone.setAttribute('aria-label','טלפון לאימות קבלת המשלוח');
        var confirm=el('button','','אישור קבלת ההזמנה');confirm.type='button';
        var feedback=el('p','track-receipt-confirm__feedback','');feedback.hidden=true;
        confirm.addEventListener('click',async function(){
          if(!String(phone.value||'').trim()){feedback.hidden=false;feedback.textContent='צריך להזין מספר טלפון תואם להזמנה.';return;}
          var approved=window.confirm('אני מאשר/ת שכל הפריטים בהזמנה נמצאים אצלי. האם להמשיך?');if(!approved)return;
          confirm.disabled=true;feedback.hidden=false;feedback.textContent='מאמתים את פרטי ההזמנה…';
          try{var response=await fetch('/api/tracking/confirm-receipt',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({orderRef:data.parentOrderRef||data.orderRef,phone:phone.value})});
            var body=await response.json();if(!response.ok||!body.ok)throw new Error(response.status===403?'מספר הטלפון אינו תואם להזמנה.':'לא ניתן לשמור את האישור כרגע.');
            data.receiptConfirmedAt=body.confirmedAt;render(data);
          }catch(err){feedback.textContent=err.message||'לא ניתן לאשר קבלה.';}finally{confirm.disabled=false;}
        });
        box.append(phone,confirm);receipt.append(box,feedback);
      }
      result.appendChild(receipt);
    }

    var shipments=Array.isArray(data.shipments)?data.shipments:[];
    if(shipments.length){
      var parcels=el('section','track-parcels');
      var parcelsHead=el('div','track-parcels__head');
      var parcelsTitle=el('div');
      parcelsTitle.appendChild(el('span','track-status-card__eyebrow','מעקב לפי משלוח'));
      parcelsTitle.appendChild(el('h3','',shipments.length===1?'משלוח אחד':'סה״כ '+shipments.length+' משלוחים'));
      parcelsHead.appendChild(parcelsTitle);
      parcelsHead.appendChild(el('p','',data.itemSpecific?'אלה המשלוחים שמחוברים למוצר שבחרת.':'מוצר יכול להתחלק לכמה משלוחים, וכל משלוח מוצג בנפרד.'));
      parcels.appendChild(parcelsHead);

      if(data.pickupVerificationRequired){
        var verifyBox=el('section','track-pickup-verify');
        var verifyCopy=el('div','track-pickup-verify__copy');
        verifyCopy.appendChild(el('strong','','אימות לפני הצגת פרטי האיסוף'));
        verifyCopy.appendChild(el('span','','כדי לראות את כתובת האיסוף, הקוד או מספר החבילה, הזינו את מספר הטלפון ששויך להזמנה.'));
        verifyBox.appendChild(verifyCopy);
        var verifyForm=el('div','track-pickup-verify__form');
        var phoneInput=document.createElement('input');
        phoneInput.type='tel';
        phoneInput.inputMode='tel';
        phoneInput.autocomplete='tel';
        phoneInput.placeholder='מספר טלפון';
        phoneInput.setAttribute('aria-label','מספר טלפון לאימות ההזמנה');
        var verifyButton=el('button','track-pickup-verify__button','הצגת פרטי האיסוף');
        verifyButton.type='button';
        var verifyError=el('p','track-pickup-verify__error','');
        verifyError.hidden=true;
        verifyButton.addEventListener('click',async function(){
          var phone=String(phoneInput.value||'').trim();
          verifyError.hidden=true;
          if(!phone){verifyError.textContent='הזינו את מספר הטלפון ששויך להזמנה.';verifyError.hidden=false;phoneInput.focus();return}
          verifyButton.disabled=true;verifyButton.textContent='מאמת…';
          try{
            var requestedOrder=String(data.orderRef||orderInput.value||'').trim();
            var verifiedAttempt=await fetchTracking(requestedOrder,phone);
            if(!verifiedAttempt.response.ok)throw new Error(trackingErrorMessage(verifiedAttempt.response,verifiedAttempt.body,true));
            render(verifiedAttempt.body);
          }catch(err){verifyError.textContent=err.message||'לא ניתן לאמת את המספר כרגע.';verifyError.hidden=false}
          finally{verifyButton.disabled=false;verifyButton.textContent='הצגת פרטי האיסוף'}
        });
        phoneInput.addEventListener('keydown',function(event){if(event.key==='Enter'){event.preventDefault();verifyButton.click()}});
        verifyForm.appendChild(phoneInput);
        verifyForm.appendChild(verifyButton);
        verifyBox.appendChild(verifyForm);
        verifyBox.appendChild(verifyError);
        parcels.appendChild(verifyBox);
      }

      var list=el('div','track-parcels__list');
      shipments.forEach(function(shipment,index){
        var card=el('article','track-parcel is-'+(shipment.status||'preparing')+(shipment.pickupReady?' is-pickup':''));
        var topRow=el('div','track-parcel__top');
        var name=el('div');
        name.appendChild(el('span','track-parcel__number','משלוח '+(shipment.packageNumber||index+1)));
        name.appendChild(el('strong','',shipment.productName||'מוצר'));
        if(shipment.qty>1)name.appendChild(el('small','track-parcel__qty','כמות '+shipment.qty));
        topRow.appendChild(name);
        var orderWrap=el('div','track-parcel__tracking');
        orderWrap.appendChild(el('span','','מספר הזמנה VerSans'));
        orderWrap.appendChild(el('strong','',(/^VS-[0-9]+$/.test(data.parentOrderRef||'') ? data.parentOrderRef : shipment.itemOrderRef)||''));
        topRow.appendChild(orderWrap);
        card.appendChild(topRow);
        var statusBox=el('div','track-parcel__status');
        statusBox.appendChild(el('span','','סטטוס'));
        statusBox.appendChild(el('strong','',shipment.statusLabel||'ההזמנה בהכנה'));
        card.appendChild(statusBox);
        if(shipment.description)card.appendChild(el('p','track-parcel__description',shipment.description));
        if(shipment.pickupReady){
          var alert=el('div','track-pickup-alert');
          alert.appendChild(el('strong','','החבילה מחכה לך לאיסוף'));
          alert.appendChild(el('span','','מומלץ לאסוף אותה בהקדם בהתאם להנחיות חברת השילוח, כדי למנוע החזרה לשולח.'));
          card.appendChild(alert);

          if(shipment.pickupDetailsLocked){
            card.appendChild(el('p','track-pickup-locked-note','פרטי האיסוף יוצגו לאחר אימות מספר הטלפון של ההזמנה.'));
          }

          var pickup=shipment.pickupDetails&&typeof shipment.pickupDetails==='object'?shipment.pickupDetails:null;
          if(pickup){
            var detailRows=[
              ['נקודת איסוף',pickup.pickupPoint],
              ['כתובת',pickup.address],
              ['קוד איסוף',pickup.pickupCode],
              ['מספר לאיסוף',pickup.pickupReference],
              ['מספר ארונית',pickup.lockerNumber],
              ['מספר מדף',pickup.shelfNumber],
              ['קוד אימות',pickup.verificationCode],
              ['מספר חבילה',pickup.packageNumber],
              ['שעות פתיחה',pickup.openingHours],
              ['מועד אחרון לאיסוף',pickup.deadline],
              ['תאריך הגעה',pickup.arrivalDate]
            ].filter(function(row){return String(row[1]||'').trim()});
            if(detailRows.length){
              var details=el('section','track-pickup-details');
              details.appendChild(el('h4','','פרטי איסוף'));
              var detailsList=el('div','track-pickup-details__list');
              detailRows.forEach(function(row){
                var detail=el('div','track-pickup-details__row');
                detail.appendChild(el('span','',row[0]));
                detail.appendChild(el('strong','',String(row[1]).trim()));
                detailsList.appendChild(detail);
              });
              details.appendChild(detailsList);
              if(String(pickup.confirmationUrl||'').trim()){
                var confirmWrap=el('div','track-pickup-confirm');
                confirmWrap.appendChild(el('span','','לאחר קבלת המשלוח:'));
                var confirmLink=document.createElement('a');
                confirmLink.href=String(pickup.confirmationUrl).trim();
                confirmLink.target='_blank';
                confirmLink.rel='noopener noreferrer';
                confirmLink.textContent='אישור קבלת המשלוח';
                confirmWrap.appendChild(confirmLink);
                details.appendChild(confirmWrap);
              }
              card.appendChild(details);
            }
          }
        }
        if(shipment.location||shipment.updatedAt){
          var meta=el('div','track-parcel__meta');
          if(shipment.location){var loc=el('span','');loc.textContent='מיקום: '+shipment.location;meta.appendChild(loc)}
          if(shipment.updatedAt){var upd=el('span','');upd.textContent='עודכן: '+fmtDate(shipment.updatedAt);meta.appendChild(upd)}
          card.appendChild(meta);
        }
        list.appendChild(card);
      });
      parcels.appendChild(list);
      result.appendChild(parcels);
    }
  }

  function itemRefParts(value){
    var match=/^(.*)-P(\d{2,3})$/i.exec(String(value||'').trim());
    if(!match||!match[1])return null;
    var oneBased=Number(match[2]);
    if(!Number.isInteger(oneBased)||oneBased<1)return null;
    return {parent:match[1],index:oneBased-1};
  }

  async function fetchTracking(order,phone){
    var options={headers:{Accept:'application/json'},credentials:'same-origin'};
    var url='/api/tracking?order='+encodeURIComponent(order);
    if(phone){
      url='/api/tracking';
      options.method='POST';
      options.headers={'Accept':'application/json','Content-Type':'application/json'};
      options.body=JSON.stringify({order:order,phone:phone});
    }
    var response=await fetch(url,options);
    var body=null;try{body=await response.json()}catch(_){}
    return {response:response,body:body};
  }

  function trackingErrorMessage(response,body,verifying){
    var code=String(body&&body.error||'');
    if(response&&response.status===429)return 'בוצעו יותר מדי ניסיונות. המתינו כמה דקות ונסו שוב.';
    if(verifying&&(response&&response.status===403||code==='phone_verification_failed'))return 'מספר הטלפון לא תואם להזמנה.';
    if(code==='invalid_phone')return 'הזינו מספר טלפון תקין.';
    if(response&&response.status===404)return 'לא מצאנו הזמנה עם המספר הזה. בדקו שהמספר הוזן בדיוק כפי שקיבלתם אותו.';
    return 'לא ניתן לבדוק את ההזמנה כרגע. נסו שוב בעוד רגע.';
  }

  // Compatibility fallback: if an older backend deployment does not yet resolve
  // product order numbers (…-P01), retry the parent order and isolate the exact
  // product in the browser. This keeps the number the customer received usable.
  function isolateRequestedProduct(body,requested,parts){
    if(!body||!parts||!Array.isArray(body.shipments))return body;
    var shipment=body.shipments[parts.index];
    if(!shipment)return null;
    return Object.assign({},body,{
      orderRef:requested,
      parentOrderRef:body.parentOrderRef||parts.parent,
      itemSpecific:true,
      status:shipment.status||body.status,
      statusLabel:shipment.statusLabel||body.statusLabel,
      description:shipment.description||body.description,
      detail:null,
      location:shipment.location||null,
      updatedAt:shipment.updatedAt||null,
      shipments:[shipment]
    });
  }

  function requestOrderPhone(order){
    result.replaceChildren();result.hidden=false;
    var box=el('section','track-pickup-verify');
    var copy=el('div','track-pickup-verify__copy');
    copy.appendChild(el('strong','','אימות הזמנה'));
    copy.appendChild(el('span','','כדי להציג את סטטוס ההזמנה, הזינו את מספר הטלפון ששויך להזמנה.'));
    var row=el('div','track-pickup-verify__form');
    var input=el('input');input.type='tel';input.inputMode='tel';input.autocomplete='tel';input.placeholder='מספר טלפון';input.setAttribute('aria-label','מספר טלפון לאימות ההזמנה');
    var button=el('button','track-pickup-verify__button','בדיקת סטטוס');button.type='button';
    var error=el('p','track-pickup-verify__error','');error.hidden=true;
    button.addEventListener('click',async function(){
      var phone=input.value.trim();error.hidden=true;
      if(!phone){error.textContent='הזינו את מספר הטלפון ששויך להזמנה.';error.hidden=false;input.focus();return;}
      button.disabled=true;
      try{var attempt=await fetchTracking(order,phone);if(!attempt.response.ok)throw new Error(trackingErrorMessage(attempt.response,attempt.body,true));if(orderInput.value.trim()!==order)return;render(attempt.body);history.replaceState(null,'','/track?order='+encodeURIComponent(order));}
      catch(e){error.textContent=e.message||'לא ניתן לאמת את ההזמנה.';error.hidden=false;}
      finally{button.disabled=false;}
    });
    input.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();button.click();}});
    row.append(input,button);box.append(copy,row,error);result.append(box);input.focus();
  }

  form.addEventListener('submit',async function(event){
    event.preventDefault();errorBox.hidden=true;result.hidden=true;submit.disabled=true;submit.textContent='בודק…';
    var order=orderInput.value.trim();
    try{
      var attempt=await fetchTracking(order);
      var response=attempt.response,body=attempt.body;
      if(response.status===403&&body&&body.error==='order_phone_required'){requestOrderPhone(order);return;}
      if(!response.ok&&response.status===404){
        var parts=itemRefParts(order);
        if(parts){
          var parentAttempt=await fetchTracking(parts.parent);
          if(parentAttempt.response.ok){
            var isolated=isolateRequestedProduct(parentAttempt.body,order,parts);
            if(isolated){response=parentAttempt.response;body=isolated}
          }
        }
      }
      if(!response.ok)throw new Error(trackingErrorMessage(response,body,false));
      render(body);history.replaceState(null,'','/track?order='+encodeURIComponent(order));
    }catch(err){errorBox.textContent=err.message||'אירעה שגיאה';errorBox.hidden=false}
    finally{submit.disabled=false;submit.textContent='בדיקת סטטוס'}
  });

  // A personalized /track?order=... link from WhatsApp should open the
  // customer's tracking result immediately, without another manual click.
  if(initialOrder){
    setTimeout(function(){
      if(typeof form.requestSubmit==='function') form.requestSubmit();
      else submit.click();
    },0);
  }
})();
