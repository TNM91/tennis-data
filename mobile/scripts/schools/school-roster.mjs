// Shared fictional roster for the offline coach workspace.
const jv=['Ada Bell','Lily Ross','Tess Stone','Ella Hill','Ana Shah','Jo Park','Jane Wu','Ruby Gray','June Moss','Eve Cole','Leah Hunt','Zoe Ford','Ali King','Lucy Lin','Eva James','Maya Diaz']
export const combinedRoster=d=>[...d.roster,...jv.map((display,i)=>({display,id:'jv'+i}))]
