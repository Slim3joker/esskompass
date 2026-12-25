// Läuft einmal beim Serverstart.
export async function register(){
 if(process.env.NEXT_RUNTIME==="nodejs"){const {startup}=await import("./lib/startup");startup();}
}
