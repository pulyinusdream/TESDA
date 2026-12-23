// Batch 12B: native occurrence write orchestration.
// Caller must already authenticate and hold itsm.state FOR UPDATE.
import {createOccurrenceRepository,NATIVE_OCCURRENCE_REPOSITORY_VERSION} from '../repositories/maintenance-occurrence.mjs';
import {createOccurrenceRules,CompatibilityFallback} from './maintenance-occurrence-rules.mjs';
export const NATIVE_OCCURRENCE_VERSION='12B';
if(NATIVE_OCCURRENCE_REPOSITORY_VERSION!==NATIVE_OCCURRENCE_VERSION)throw new Error('Mismatched Batch 12B occurrence repository.');
export async function saveNativeMaintenanceOccurrence(tx,action,request,state,sheets){
  // A compatibility fallback cannot modify the caller's state or SQL.
  const properties=structuredClone(state.properties);
  const service=createOccurrenceRules(createOccurrenceRepository(tx),sheets,{properties});
  try {
    const response=await service[action](request);
    return {response,properties};
  }catch(error){
    if(error instanceof CompatibilityFallback)return null;
    throw error;
  }
}