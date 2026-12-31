/* Installation is optional. File:// play remains supported without a service worker. */
if('serviceWorker' in navigator && ['https:','http:'].includes(location.protocol)){
 window.addEventListener('load',()=>{
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'})
   .catch(error=>console.warn('Modo offline indisponível:',error));
 });
}
