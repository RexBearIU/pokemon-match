// Both modes share a static landscape. Only the heading changes with the task.
function updateBanner(isPair){
 const intro=document.querySelector('header .intro');
 intro.querySelector('h1').replaceChildren(isPair?'我們有多':'我是哪一隻',el('span','',isPair?'合拍？':'寶可夢？'));
 const subtitle=intro.querySelector('p');
 if(isPair)subtitle.textContent='一起配對，或選一隻寶可夢測契合度。';
 else subtitle.replaceChildren(el('b','',D.length.toLocaleString('en-US')),' 種寶可夢，誰最像你？');
}
