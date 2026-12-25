import type {MetadataRoute} from "next";

// Macht den Esskompass auf dem Handy installierbar (Symbol auf dem Startbildschirm, ohne Browserleiste).
// Langer Druck aufs Symbol: „Essen sprechen“ öffnet direkt das Mikrofon.
export default function manifest():MetadataRoute.Manifest{
 return {
  id:"/",
  name:"Esskompass",
  short_name:"Esskompass",
  description:"Dein Ernährungstagebuch: Essen einsprechen, Kalorien und Energie im Blick.",
  lang:"de",
  start_url:"/",
  scope:"/",
  display:"standalone",
  orientation:"portrait",
  background_color:"#f4f8f7",
  theme_color:"#f4f8f7",
  icons:[
   {src:"/icons/icon-192.png",sizes:"192x192",type:"image/png",purpose:"any"},
   {src:"/icons/icon-512.png",sizes:"512x512",type:"image/png",purpose:"any"},
   {src:"/icons/maskable-512.png",sizes:"512x512",type:"image/png",purpose:"maskable"},
  ],
  shortcuts:[
   {name:"Essen sprechen",short_name:"Sprechen",description:"Öffnet direkt das Mikrofon",url:"/?sprechen=1",icons:[{src:"/icons/mic-96.png",sizes:"96x96",type:"image/png"}]},
  ],
 };
}
