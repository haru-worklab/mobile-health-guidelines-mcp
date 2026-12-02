/** Contiguous source sections: offsets always refer to the untouched PDF extraction. */
export type EvidenceSection={id:string;start:number;end:number;text:string;has_caution:boolean};
const caution=/(?:※|단,|다만|예외|금지|불가|않아도|않으셔도|필요.{0,3}없)/;
export function splitEvidenceSections(id:string,text:string):EvidenceSection[]{
 const starts=[0];let offset=0;
 for(const line of text.split('\n')){
  if(offset&&/^\s*[▶○●‣]\s*\S/.test(line)&&!caution.test(line)&&offset-starts[starts.length-1]>=80)starts.push(offset);
  offset+=line.length+1;
 }
 // Keep short trailing titles/notes attached. Never split a table or long section by size.
 if(starts.length>1&&text.slice(starts.at(-1)).replace(/\s/g,'').length<12)starts.pop();
 return starts.map((start,i)=>{const end=starts[i+1]??text.length;const part=text.slice(start,end);return {id:`${id}:s${i+1}`,start,end,text:part,has_caution:caution.test(part)};});
}
export function rankEvidenceSections(sections:EvidenceSection[],terms:string[]){
 const normalize=(s:string)=>s.normalize('NFKC').replace(/\s/g,'').toLowerCase();
 return sections.map(section=>{
  const text=normalize(section.text);let score=0;
  for(const term of terms){if(text.includes(term))score+=Math.min(term.length,8)*(1+Math.log1p(text.split(term).length-1));}
  return {section,score:score/Math.sqrt(Math.max(1,text.length/700))};
 }).sort((a,b)=>b.score-a.score||a.section.start-b.section.start);
}
