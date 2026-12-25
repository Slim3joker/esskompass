import {headers} from "next/headers";
import {redirect} from "next/navigation";
import {authenticatedUser} from "@/lib/auth";
import Home from "@/components/esskompass/home";
export const dynamic="force-dynamic";
export default async function Page(){
 const incoming=await headers();
 if(!authenticatedUser(new Request("http://esskompass.local",{headers:incoming})))redirect("/login");
 return <Home/>;
}