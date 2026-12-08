'use strict';
(function(){
  const labels=['15%','10%','20%','25%','צמיד טניס','שרשרת טניס','2 זוגות משקפי שמש'];
  const wheel=document.getElementById('wheel'),spin=document.getElementById('spinButton'),form=document.getElementById('verifyForm'),vmsg=document.getElementById('accessMessage'),wmsg=document.getElementById('wheelMessage');
  let verified=false,played=false,rotation=0;
  function setMessage(el,message,error){el.textContent=message;el.className=error?'error':'';}
  for(let i=0;i<labels.length;i++){
    // The wheel segments are visual only. Actual odds are clearly disclosed below.
    const el=document.createElement('div');el.className='segment'+([0,2,4,6].includes(i)?' light':'');el.textContent=labels[i];
    const angle=(i+.5)*360/labels.length,rad=(angle-90)*Math.PI/180;
    const radius=112;
    el.style.left=`calc(50% + ${Math.cos(rad)*radius}px)`;
    el.style.top=`calc(50% + ${Math.sin(rad)*radius}px)`;
    el.style.transform=`translate(-50%, -50%) rotate(${angle>90&&angle<270?angle-180:angle}deg)`;
    wheel.appendChild(el);
  }
  async function post(url,payload){
    const r=await fetch(url,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const data=await r.json().catch(()=>({}));if(!r.ok||!data.ok)throw new Error(data.error||'request_failed');return data;
  }
  const codeForm=document.getElementById('codeForm'),codeInput=document.getElementById('accessCode'),refInput=document.getElementById('orderRef'),phoneInput=document.getElementById('phone');
  let requestedRef='',auth=null,requestVersion=0;
  function invalidate(){requestVersion++;verified=false;auth=null;requestedRef='';spin.disabled=true;codeForm.hidden=true;codeInput.value='';}
  refInput.addEventListener('input',invalidate);phoneInput.addEventListener('input',invalidate);
  const errors={order_not_verified:'לא הצלחנו לאמת את הפרטים או שהקוד פג. בדקו את הפרטים ובקשו קוד חדש.',invalid_order_number:'בדקו שמספר ההזמנה תקין.',rate_limited:'בוצעו יותר מדי ניסיונות. נסו שוב מאוחר יותר.',service_unavailable:'שליחת קוד אימות אינה זמינה כרגע. פנו לשירות הלקוחות או נסו שוב מאוחר יותר.'};
  form.addEventListener('submit',async e=>{
    e.preventDefault();invalidate();const version=requestVersion,ref=refInput.value.trim(),button=document.getElementById('verifyButton');button.disabled=true;setMessage(vmsg,'שולחים קוד אימות...',false);
    try{
      await post('/api/prizes/request',{orderRef:ref,phone:phoneInput.value.trim()});
      if(version!==requestVersion)return;
      requestedRef=ref;codeForm.hidden=false;setMessage(vmsg,'קוד אימות נשלח למייל המקורי של ההזמנה. יש להעתיק אותו לכאן בתוך 15 דקות.',false);codeInput.focus();
    }catch(err){if(version===requestVersion)setMessage(vmsg,errors[err.message]||'הבדיקה נכשלה. נסו שוב.',true);}
    finally{button.disabled=false;}
  });
  codeForm.addEventListener('submit',async e=>{
    e.preventDefault();if(!requestedRef)return;const version=requestVersion,button=document.getElementById('codeButton'),payload={orderRef:requestedRef,token:codeInput.value.trim()};button.disabled=true;verified=false;auth=null;spin.disabled=true;
    try{
      const data=await post('/api/prizes/check',payload);if(version!==requestVersion)return;
      auth=payload;verified=true;played=false;spin.disabled=false;codeInput.value='';codeForm.hidden=true;
      spin.textContent=data.alreadyPlayed?'הצגת הזכייה הקיימת':'סובבו את גלגל המזל';setMessage(vmsg,data.alreadyPlayed?'כבר סובבתם בעבר — נציג את הפרס שכבר הוקצה להזמנה.':'ההזמנה אומתה! אפשר לסובב את הגלגל.',false);
    }catch(err){if(version===requestVersion)setMessage(vmsg,errors[err.message]||'הבדיקה נכשלה. נסו שוב.',true);}
    finally{button.disabled=false;}
  });
  spin.addEventListener('click',async()=>{
    if(!verified||played||!auth)return;const version=requestVersion;spin.disabled=true;setMessage(wmsg,'מגלים את הפרס שלך...',false);
    try{
      const data=await post('/api/prizes/spin',auth);if(version!==requestVersion)return;played=true;
      const index=data.prize.winIndex;
      const onCurrentWheel=Number.isInteger(index)&&index>=0&&index<labels.length;
      if(onCurrentWheel){
        const sector=360/labels.length;
        const target=(360-(index+.5)*sector)%360;
        const previous=((rotation%360)+360)%360;
        rotation+=360*6+((target-previous+360)%360);
        wheel.style.transform=`rotate(${rotation}deg)`;
      }
      window.setTimeout(()=>{
        if(version!==requestVersion)return;
        wmsg.className='result';wmsg.textContent='';
        const headline=document.createElement('strong');headline.textContent='מזל טוב! '+data.prize.label;wmsg.appendChild(headline);
        if(data.prize.couponCode){wmsg.appendChild(document.createElement('br'));const code=document.createElement('span');code.className='code';code.textContent=data.prize.couponCode;wmsg.appendChild(code);}
        const note=document.createElement('p');note.textContent=data.emailSent?'שלחנו גם את פרטי הזכייה למייל ההזמנה.':'הפרס נשמר. אם המייל עדיין לא נשלח, תוכלו לנסות שוב עם אותם פרטים.';wmsg.appendChild(note);
      },onCurrentWheel?5100:0);
      spin.textContent='הזכייה נשמרה — סיבוב אחד להזמנה';
    }catch(err){if(version!==requestVersion)return;played=false;spin.disabled=false;setMessage(wmsg,errors[err.message]||'הפעולה נכשלה. אפשר לנסות שוב.',true);}
  });
})();
