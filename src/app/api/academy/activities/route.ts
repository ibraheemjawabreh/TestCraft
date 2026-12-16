import { z } from 'zod'
import { apiUser, apiFailure, checkOrigin, ApiError , readRequestText } from '@/lib/auth/api-auth'
import { submissionSchema } from '@/lib/curriculum/grading'
import { readActivities } from '@/lib/academy/activities'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 try{
 const {db,user}=await apiUser()
 const lesson=z.string().uuid().parse(new URL(request.url).searchParams.get('lesson'))
 return Response.json({data:await readActivities(db,lesson,user.id)})
 }catch(e){return apiFailure(e)}
}
export async function POST(request:Request){
 try{
 checkOrigin(request)
 const {db}=await apiUser()
 const raw=await readRequestText(request,10000);if(raw.length>10000)throw new ApiError(413,'Response too large')
 const s=submissionSchema.parse(JSON.parse(raw))
 const result=await db.rpc('curriculum_submit_activity',{p_activity:s.activity_id,p_request:s.request_id,p_selected:s.selected,p_text:s.text})
 if(result.error)throw new ApiError(400,'Complete the prerequisites and submit a valid response.')
 return Response.json({data:result.data})
 }catch(e){return apiFailure(e)}
}
