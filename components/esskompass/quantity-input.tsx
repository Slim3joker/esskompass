"use client";
import {Food,Portion,fmt} from "@/lib/nutrition";
import {foodPortions,Quantity,quantityFor} from "@/lib/portions";
import {SourceLink} from "./ui";
export function QuantityInput({food,value,onChange,compact=false}:{food:Food,value:Quantity,onChange:(v:Quantity)=>void,compact?:boolean}){
 const unit=food.basis==="100ml"?"ml":"g",portion=value.portion,presets=foodPortions(food);
 const choices=[...presets];if(portion&&!choices.some(p=>p.id===portion.id)&&portion.id!=="custom")choices.push(portion);
 const count=quantityFor(value.grams,portion),valid=Number.isFinite(count)&&count>0,display=valid?Number(count.toFixed(4)):"";
 function changeCount(n:number){onChange({grams:n*(portion?.amount??1),portion});}
 function changeUnit(id:string){
  if(id==="base"){onChange({grams:value.grams,portion:undefined});return;}
  const p=id==="custom"?{id:"custom",label:"eigene Portion",amount:100,basis:food.basis,estimated:true,sourceName:"Eigene Portionsgröße",sourceUrl:""} as Portion:choices.find(x=>x.id===id);
  onChange({grams:value.grams,portion:p});
 }
 return <div className={"quantity-input"+(compact?" compact":"")}>
 <div className="quantity-fields"><label>Einheit<select aria-label={"Einheit für "+food.name} value={portion?.id||"base"} onChange={e=>changeUnit(e.target.value)}><option value="base">{unit==="g"?"Gramm (g)":"Milliliter (ml)"}</option>{choices.map(p=><option value={p.id} key={p.id}>{p.label} · ca. {fmt(p.amount,2)} {unit}</option>)}<option value="custom">Eigene Portion festlegen</option></select></label>
 <label>{portion?"Anzahl":"Menge ("+unit+")"}<input aria-label={"Menge für "+food.name} type="number" required min={portion?".01":".1"} max={10000/(portion&&portion.amount>0?portion.amount:1)} step="any" value={display} onChange={e=>changeCount(Number(e.target.value))}/></label></div>
 {portion?.id==="custom"&&<label className="custom-portion-size">{unit==="g"?"Gramm":"Milliliter"} je Portion<input aria-label={"Größe einer Portion für "+food.name} type="number" required min=".1" max="10000" step="any" value={portion.amount||""} onChange={e=>{const amount=Number(e.target.value);onChange({grams:(valid?count:1)*amount,portion:{...portion,amount}});}}/></label>}
 {portion&&<><div className="quantity-shortcuts" aria-label={"Schnellmengen für "+food.name}>{[.5,1,2,3,6].map(n=><button className={count===n?"active":""} type="button" key={n} onClick={()=>changeCount(n)}>{fmt(n)}</button>)}</div><p className="quantity-estimate">1 × {portion.label} ≈ {fmt(portion.amount,2)} {unit}{value.grams>0&&<> · zusammen ≈ <strong>{fmt(value.grams,2)} {unit}</strong></>}</p>{!compact&&<p className="helper">Essbarer Anteil; Größe, Marke und Zubereitung können abweichen. <SourceLink name={portion.sourceName} url={portion.sourceUrl}/></p>}</>}
 </div>;
}
