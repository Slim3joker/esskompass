import type {NextConfig} from "next";
const nextConfig:NextConfig={
 // Nur das Docker-Image braucht die eigenständige Ausgabe, sonst läuft „npm start“ ganz normal.
 output:process.env.BUILD_STANDALONE==="1"?"standalone":undefined,
 serverExternalPackages:["node:sqlite"],
 poweredByHeader:false,
 async headers(){return [{source:"/:path*",headers:[
 {key:"X-Content-Type-Options",value:"nosniff"},
 {key:"Referrer-Policy",value:"same-origin"},
 {key:"X-Frame-Options",value:"DENY"},
 {key:"Permissions-Policy",value:"camera=(self), microphone=(self), geolocation=()"}
 ]}];}
};
export default nextConfig;
