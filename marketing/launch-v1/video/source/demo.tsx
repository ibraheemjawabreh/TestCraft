import React from 'react'
import {createRoot} from 'react-dom/client'
import {en} from '@/i18n/dictionaries/en'
import {ar} from '@/i18n/dictionaries/ar'
import {LessonViewer} from '@/components/academy/learning/lesson-viewer'
import {LearningPathTimeline} from '@/components/academy/learning/learning-path-timeline'
import {LessonActivities} from '@/components/academy/learning/lesson-activities'
import {AttemptForm} from '@/components/assessments/attempt-form'
import {LearningDashboard} from '@/components/learning/learning-dashboard'
import {ProgressDashboard} from '@/components/academy/progress/progress-dashboard'
import {Achievements} from '@/components/learning/achievements'
import type {PublicTask, TaskType} from '@/lib/assessments/model'
import type {LessonProgressItem} from '@/lib/academy/learning'
import type {LearningSnapshot} from '@/lib/learning/data'
type DemoPath = Omit<LearningSnapshot['paths'][number],'id'|'slug'|'title_ar'> & {id:number}
declare global {
  interface Window {
    demo: {en:string; ar:string; paths:DemoPath[]}
    show: (view:string)=>void
  }
}
const pair=(en:string,ar=en)=>({en,ar})
const items=(list:string[])=>list.map((s,i)=>({id:'o'+i,text:pair(s)}))
const prompts:[TaskType,string,string[]?,string[]?][]=[
['single','Which test would you run first after a checkout fix?',['An accessibility audit','A checkout smoke test','A database load test']],
['matching','Match each HTTP method to its purpose.',['POST','GET','PATCH'],['Update part of a resource','Retrieve data','Create a resource']],
['ordering','Arrange the steps of a defect investigation.',['Verify the fix','Reproduce the issue','Collect evidence']],
['categorization','Classify each observation by quality attribute.',['A search takes 12 seconds','The wrong total appears','The keyboard focus is missing'],['Usability','Functionality','Performance']],
['scenario','A shopper taps Pay twice and sees two charges. What would you investigate?',['The product image size','Duplicate payment requests','The shipping address format']],
['test_cases','Design a test case for a discount code that expires at midnight.'],
['bug_report','Write a bug report for a cart that loses its items after a page refresh.']
]
const tasks=prompts.map<PublicTask>(([kind,prompt,options=[],targets=[]],i)=>({id:'d120bd72-d8e8-4415-9141-88a621aa311'+i,kind,objective:pair(prompt),skill:kind,scenario:"demo",tags:[],difficulty:"beginner",partial:false,prompt:pair(prompt),manual:i>=5,points:10,options:items(options),targets:items(targets)}))
const lessons=['Software Testing Fundamentals','QA vs QC','Anatomy of an Effective Bug Report','Defect Severity vs Priority','Defect Lifecycle'].map<LessonProgressItem>((title,i)=>({id:String(i),summary:null,sort_order:i+1,is_completed:i<3,related_challenge_id:null,related_challenge_title:null,challenge_submitted:false,title,estimated_minutes:12,difficulty:'Beginner',is_unlocked:i<4,status:i<3?'completed':i===3?'current':'locked'}))
const milestones:[string,string,string,number][]=[['First Step','Complete your first published lesson.','lessons',1],['Dedicated Learner','Complete 10 distinct published lessons.','lessons',10],['Module Master','Complete every required published lesson in one module.','module',7]]
const badges=milestones.map(([name,d,rule,target],id)=>({id:String(id),key:rule,legacy:false,eligible:true,earned_at:null,name:pair(name),description:pair(d),earned:true,value:target,rule,target}))
const snap:LearningSnapshot={submissions:5,best_score:0,recent:null,completed:35,total:98,completed_modules:5,modules:14,submitted_assessments:5,pending_reviews:0,completed_paths:0,accessible:56,next:{lesson_id:null,started:false},paths:window.demo.paths.map(p=>({...p,id:String(p.id),slug:p.title_en.toLowerCase().replaceAll(" ","-"),title_ar:p.title_en})),achievements:badges,assessments:[]}
const activity=Promise.resolve({activities:[{id:'a',version:1,module_assessment:false,kind:'single',prompt:pair('What additional evidence would help the team assess the impact of a checkout failure?'),options:items(['The number of affected shoppers','The color of the cart icon','The day the site was designed'])}],attempts:[]})
const mount=document.getElementById('app')
if(!mount) throw Error('Missing demo mount')
const root=createRoot(mount)
window.show=(view)=>{
const locale=view==='arabic'?'ar':'en',d=locale==='ar'?ar:en
document.documentElement.dir=locale==='ar'?'rtl':'ltr'
document.documentElement.lang=locale
document.documentElement.className=view==='english'||view==='activity'?'light':'dark'
root.render(<main key={view} className="academy-shell p-6 text-foreground">
{view==='modules'?<LearningPathTimeline lessons={lessons} dictionary={d} locale="en"/>:
view==='tasks'?<AttemptForm locale="en" module="demo" version={1} tasks={tasks} storageKey="demo"/>:
view==='home'?<LearningDashboard snapshot={snap} locale="en" compact name="Noor"/>:
view==='progress'?<ProgressDashboard progress={snap} dictionary={d} displayName="Noor" locale="en"/>:
view==='badges'?<Achievements badges={badges} locale="en"/>:
view==='activity'?<LessonActivities initial={activity} lessonId="demo" locale="en" dictionary={d}/>:
<LessonViewer lesson={{id:'demo',learning_path_id:'0',slug:'severity-vs-priority',summary:'',objectives:[],sort_order:4,is_completed:false,is_locked:false,title:locale==='ar'?'خطورة العيب مقابل الأولوية':'Defect Severity vs Priority',learning_path_title:'QA Foundations',estimated_minutes:12,difficulty:'Beginner',content:window.demo[locale]}} dictionary={d} locale={locale}/>}
</main>)
}
