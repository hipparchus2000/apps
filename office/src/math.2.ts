
(function(){
 try{if(window.self!==window.top||window.LenaAndroid)document.documentElement.classList.add('lena-embedded');}catch(_e){document.documentElement.classList.add('lena-embedded');}
 function widen(){document.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach(function(i){
   if(!/image/.test(i.accept||''))i.accept='*/*';});
   var lang=document.getElementById('lenaosLang');
   var bar=document.querySelector('.toolbar,#toolbar');
   if(lang&&bar&&lang.parentNode!==bar)bar.appendChild(lang);
   else if(lang&&!bar){lang.style.top='auto';lang.style.bottom='6px';}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',widen);else widen();
 window.LenaOfficeDownload=function(filename: string,blob: Blob){
   if(!window.LenaAndroid||!LenaAndroid.saveFile)return false;
   var r=new FileReader();
   r.onload=function(){try{LenaAndroid.saveFile(filename,blob.type||'application/octet-stream',
     String(r.result).split(',')[1]||'');}catch(_e){}};
   r.readAsDataURL(blob);return true;};
})();
