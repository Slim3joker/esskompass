// Erzeugt die App-Symbole für das Handy (Startbildschirm) aus dem Esskompass-Zeichen.
// Aufruf: node scripts/build-icons.mjs
import sharp from "sharp";
import {mkdirSync} from "node:fs";

const green="#087c67";
const glyph='<path d="M20 13v14m7-14v14m-14-14v14c0 7 14 7 14 0M20 32v19m25-38v38m0-38c-10 6-11 23 0 23" fill="none" stroke="white" stroke-width="4" stroke-linecap="round"/>';
// rund: Symbol mit Ecken (Android "any"); voll: randlos, Zeichen in der sicheren Zone (maskable, Apple)
const rounded=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${green}"/>${glyph}</svg>`;
const full=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${green}"/><g transform="translate(9.6 9.6) scale(0.7)">${glyph}</g></svg>`;
const mic=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="${green}"/><g transform="translate(3.6 3.6) scale(0.7)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></g></svg>`;

mkdirSync("public/icons",{recursive:true});
const out=[["icon-192.png",rounded,192],["icon-512.png",rounded,512],["maskable-512.png",full,512],["apple-touch-icon.png",full,180],["mic-96.png",mic,96]];
for(const [name,svg,size] of out){
 await sharp(Buffer.from(svg),{density:Math.ceil(72*size/64)}).resize(size,size).png().toFile("public/icons/"+name);
 console.log("public/icons/"+name);
}
