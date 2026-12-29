import React from 'react'
import {z} from 'zod'
import {createRoot} from 'react-dom/client'
import {en} from '../src/i18n/dictionaries/en'
import {ar} from '../src/i18n/dictionaries/ar'
import {CurriculumFactory} from '../src/components/admin/curriculum/curriculum-factory'
import {ImportCurriculum,downloadCurriculum} from '../src/components/admin/curriculum/import-curriculum'
import {CurriculumDeleteDialog} from '../src/components/admin/curriculum/curriculum-delete-dialog'
import {LessonPracticeEditor} from '../src/components/admin/curriculum/lesson-practice-editor'
import {LessonViewer} from '../src/components/academy/learning/lesson-viewer'
import {LessonActivities} from '../src/components/academy/learning/lesson-activities'
import {PracticalAppRenderer} from '../src/components/practical-apps/PracticalAppRenderer'
import {BugReportForm} from '../src/components/academy/challenges/bug-report-form'
import {MyChallengeReports} from '../src/components/academy/challenges/my-challenge-reports'
import {ReviewForm} from '../src/components/admin/challenges/review-form'
import {FeedbackPortal} from '../src/components/feedback/feedback-portal'
import {FeedbackTriageForm} from '../src/components/feedback/feedback-triage-form'
const f=(window as any).__FIXTURE__,locale=f.locale as 'en'|'ar',dictionary=locale==='ar'?ar:en
document.documentElement.dir=locale==='ar'?'rtl':'ltr'
const pair=z.object({en:z.string(),ar:z.string()})
const lessonData=z.object({
 activities:z.array(z.object({
  id:z.string(),version:z.number(),kind:z.string(),prompt:pair,
  options:z.array(z.object({id:z.string(),text:pair})).nullish().transform(options=>options??[]),
  module_assessment:z.literal(false),
 })),
 attempts:z.array(z.object({
  id:z.string(),activity_id:z.string(),status:z.string(),score:z.number().nullable(),
  feedback:z.object({explanation:pair.optional(),rubric:z.array(pair).optional()}),
  review_feedback:z.string().nullish().transform(text=>text??undefined),created_at:z.string().optional(),
 })),
})
// Keep one promise across Suspense retries, using the fixture's actual published lesson and attempts.
async function loadLessonData(lessonId:string){
 const response=await fetch('/api/academy/activities?lesson='+encodeURIComponent(lessonId))
 if(!response.ok)throw new Error('Unable to load fixture activities')
 return z.object({data:lessonData}).parse(await response.json()).data
}
const initial:React.ComponentProps<typeof LessonActivities>['initial']=
 f.view==='lesson'?loadLessonData(z.string().uuid().parse(f.lesson.id)):Promise.resolve(null)
function DeleteFixture(){
 const [open,setOpen]=React.useState(true),[result,setResult]=React.useState<any>(null)
 return <>
  <button onClick={()=>setOpen(true)}>Open deletion dialog</button>
  {open&&<CurriculumDeleteDialog target={f.target} locale={locale} onClose={()=>setOpen(false)} onDeleted={value=>{setResult(value);setOpen(false)}}/>}
  {result&&<div role="status">{locale==='ar'?'تم حذف المحتوى وحفظ نسخة احتياطية.':'Content deleted. A backup was saved.'}<button onClick={()=>downloadCurriculum('backup',result.backup_id)}>{locale==='ar'?'تنزيل نسخة ما قبل الحذف':'Download pre-deletion backup'}</button></div>}
 </>
}
function App(){
 return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
  <p className="text-xs text-muted-foreground">Isolated UI fixture · no live account or model</p>
  {f.view==='admin'&&<CurriculumFactory dictionary={dictionary} locale={locale}/>}
  {f.view==='import'&&<ImportCurriculum locale={locale}/>}
  {f.view==='delete'&&<DeleteFixture/>}
  {f.view==='practice'&&<LessonPracticeEditor lessonId={f.lesson.id} initial={f.practice} updatedAt={f.lesson.updated_at} published={f.lesson.is_published} locale={locale} dictionary={dictionary}/>}
  {f.view==='lesson'&&<><LessonViewer lesson={f.lesson} dictionary={dictionary} locale={locale}/>
   <React.Suspense fallback={<p role="status">{dictionary.factory.loading}</p>}>
    <LessonActivities initial={initial} lessonId={f.lesson.id} dictionary={dictionary} locale={locale}/>
   </React.Suspense></>}
  {f.view==='lab'&&<><PracticalAppRenderer appKey={f.app} challengeId={f.challenge.id} config={{validEmail:'qa.tester@testcraft.dev',validPassword:'Test@12345'}} dictionary={dictionary} locale={locale}/>
   <BugReportForm challengeId={f.challenge.id} locale={locale} dictionary={dictionary}/>
   <MyChallengeReports reports={f.reports} locale={locale} base={'/' + locale + '/academy/challenges/' + f.challenge.id}/></>}
  {f.view==='review'&&<ReviewForm attemptData={f.review} dictionary={dictionary} locale={locale}/>}
  {f.view==='feedback'&&<FeedbackPortal locale={locale} initialItems={f.feedbackItems||[]} initialError={null} initialFromPath={'/'+locale+'/academy/home'} appVersion="0.1.0"/>}
  {f.view==='feedback-admin'&&f.feedbackDetail?.item&&<FeedbackTriageForm initialDetail={f.feedbackDetail} locale={locale}/>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>)

