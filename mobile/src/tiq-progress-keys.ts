// Preserve the original device keys when matching a private account copy.
export const partnerNoteKey=(owner:string,id:string)=>'tiq:partner-note:v1:'+owner+':'+id
export const reviewKey=(owner:string,id:string)=>'tiq:match-check:v1:'+owner+':'+id
export const takeawayKey=(owner:string,id:string)=>'tiq:takeaway:'+owner+':'+id
export const milestoneKey=(owner:string)=>'tiq:milestones:v1:'+owner
export const matchFocusKey=(owner:string)=>'tiq:match-focus:v1:'+owner
export const hitPlansKey=(owner:string)=>'tiq:hit-plans:v1:'+owner
export const syncKey=(owner:string)=>'tiq:sync:v1:'+owner
export const developmentKey=(owner:string)=>'tiq:development:v1:'+owner
