import {nativeDb} from "@/lib/database";
export const dynamic="force-dynamic";
export function GET(){try{nativeDb().prepare("SELECT 1").get();return Response.json({status:"ok"},{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({status:"unavailable"},{status:503});}}
