// WebKit may draw a keyboard ring on a scripted jump even when the shortcut was tapped.
// Keep the destination focused for assistive tech and restore normal focus styles on exit.
export function focusSection(target:HTMLElement,event:MouseEvent){
 if(event.detail>0){
  target.setAttribute('data-tap-arrival','')
  target.addEventListener('blur',()=>target.removeAttribute('data-tap-arrival'),{once:true})
 }
 target.focus({preventScroll:true})
}
