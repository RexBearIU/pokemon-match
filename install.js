let promptInstall;
const install=$('install'),note=$('installNote');
if(location.protocol!=='file:'&&'serviceWorker' in navigator){
 navigator.serviceWorker.register('./sw.js').catch(()=>note.textContent='這個瀏覽器未啟用離線快取。');
}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();promptInstall=event});
window.addEventListener('appinstalled',()=>{install.hidden=true;note.textContent='已安裝寶可夢配對'});
if(matchMedia('(display-mode: standalone)').matches)install.hidden=true;
install.onclick=async()=>{
 if(promptInstall){await promptInstall.prompt();await promptInstall.userChoice;promptInstall=null;return}
 note.textContent=location.protocol==='file:'?'請開啟線上網站安裝。':'iPhone 請在 Safari 的分享選單選「加入主畫面」。Android 或電腦可在瀏覽器選單選「安裝」或「加到主畫面」。若無此選項，請改用支援安裝的瀏覽器。';
};
