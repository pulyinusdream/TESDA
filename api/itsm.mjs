import {handleItsmRequest} from '../supabase/vercel-runtime.mjs';

export default function itsm(request, response) {
  return handleItsmRequest(request, response);
}
