import {handleAtlasRequest} from '../supabase/vercel-runtime.mjs';

export default function atlas(request, response) {
  return handleAtlasRequest(request, response);
}
