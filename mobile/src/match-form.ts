export type Outcome='W'|'L'|'T'

export function matchForm(form:Outcome[],label='Latest first'){
 if(!form.length)return ''
 const words={W:'Win',L:'Loss',T:'Tie'}
 return `<span class="match-form"><span>${label}</span><span>${form.slice(0,5).map(result=>
  `<b data-form="${result}"><span aria-hidden="true">${result}</span><span class="sr-only">${words[result]} </span></b>`
 ).join('')}</span></span>`
}
