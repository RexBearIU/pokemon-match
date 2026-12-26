if(location.protocol!=='file:'&&'serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('離線快取未啟用',err));
}
window.addEventListener('beforeinstallprompt',event=>event.preventDefault());
