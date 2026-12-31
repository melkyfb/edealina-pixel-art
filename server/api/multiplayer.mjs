import { fromEnvironment } from "../lib/multiplayer.mjs";
const handler=fromEnvironment();
export default function(request){return handler(request);}
