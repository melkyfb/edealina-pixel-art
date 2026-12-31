import { fromEnvironment } from "../lib/multiplayer.mjs";
import { createVercelHandler } from "../lib/vercel.mjs";
const handler=createVercelHandler(fromEnvironment());
export default async function(request,response){return handler(request,response);}
