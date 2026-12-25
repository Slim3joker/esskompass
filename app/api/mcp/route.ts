import {WebStandardStreamableHTTPServerTransport} from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {tokenUser} from "@/lib/tokens";
import {createEsskompassServer} from "@/lib/mcp-tools";
import {limited,tooMany} from "@/lib/rate-limit";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Zustandslos: pro Aufruf ein Server, nur POST. Anmeldung nur per Bearer-Schlüssel, keine Sitzungs-Cookies.
export async function POST(req:Request){
 const user=tokenUser(req);
 if(!user)return Response.json({error:"Schlüssel fehlt oder ist ungültig."},{status:401,headers:{"WWW-Authenticate":"Bearer"}});
 if(limited(user,"mcp"))return tooMany();
 if(Number(req.headers.get("content-length")||0)>64_000)return Response.json({error:"Anfrage zu groß."},{status:413});
 const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
 const server=createEsskompassServer(user);
 await server.connect(transport);
 try{return await transport.handleRequest(req);}
 finally{void server.close();}
}
const notAllowed=()=>Response.json({jsonrpc:"2.0",error:{code:-32000,message:"Nur POST."},id:null},{status:405,headers:{Allow:"POST"}});
export const GET=notAllowed;
export const DELETE=notAllowed;
