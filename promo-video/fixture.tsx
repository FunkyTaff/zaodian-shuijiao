// A network-free stage for the actual Windows React views. All Electron calls stay in memory.
import React from 'react'
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import {MainPanelView} from '../apps/desktop/renderer/src/views/MainPanelView'
import {PrimaryLockView} from '../apps/desktop/renderer/src/views/LockscreenView'
import {Warn30mView, Warn10mView, Warn5mView} from '../apps/desktop/renderer/src/views/WarningOverlays'
import {
 DEFAULT_SETTINGS,createInitialDaytimeState,computeDaytimeSummary,createDefaultQuestions,
 createFreshSession,createMissedDayRecord,resolveNightSchedule,computeLedgerStats,
 getSnoozeTierPolicy,scheduleDelayedSleep,startInterrogation,computeCoolingProgress
} from '@zaodian/core'

const root=createRoot(document.getElementById('root')!)
const views={main:MainPanelView,power:PrimaryLockView,monitor:PrimaryLockView,quiz:PrimaryLockView,
 unload:PrimaryLockView,w30:Warn30mView,w10:Warn10mView,w5:Warn5mView}
const api=window as any
api.calls=[]
api.zaodianApi={
 async addInspiration(note,source){api.calls.push(['addInspiration',note,source]);return {ok:true}},
 async scheduleSleepAfter(delay,flag,act){api.calls.push(['scheduleSleepAfter',delay,flag,act]);return {ok:true}},
 async sleepNow(){api.calls.push(['sleepNow'])},
 async cancelInterrogation(){api.calls.push(['cancelInterrogation'])}
}
function makeView(kind:string,days:number,seconds:number) {
 const settings=DEFAULT_SETTINGS
 const now=new Date(2026,11,14+days,kind==='main'?20:22,({w30:0,w10:20,w5:25,unload:30,main:58} as any)[kind]??37,seconds).getTime()
 const schedule=resolveNightSchedule(settings,now)
 const records={}
 // Same fictional ledger across the two dates: 8 perfect, 2 recovered, 1 missed, 2 overdrawn; then 7 perfect.
 const nights=('ppprpmppprpoo'+'ppppppp'.slice(0,days)).split('')
 nights.forEach((tier,i)=>{
   const date='2026-12-'+String(i+1).padStart(2,'0')
   const rec=createMissedDayRecord(date,settings)
   if(tier!=='m')Object.assign(rec,{
    settlementTier:tier==='p'?'perfect':tier==='r'?'recovered':'overdraft',coolingCompleted:true,
    idleDurationMinutes:450,snoozeCount:tier==='p'?0:tier==='r'?1:2,
    overdraftMinutes:tier==='p'?0:tier==='r'?10:30
   })
   records[date]=rec
 })
 const questions=createDefaultQuestions(now)
 const stats=computeLedgerStats(records,questions,now)
 const daytime=createInitialDaytimeState(now)
 const daytimeSummary=computeDaytimeSummary(daytime,settings.daytime,now,schedule.bedtimeAt)
 let session=createFreshSession(settings,now,{initialPhase:({main:'IDLE',w30:'WARN_30M',w10:'WARN_10M',w5:'WARN_5M',unload:'COOLING'} as any)[kind]??'LOCKED_READY'})
 if(kind==='monitor'){
   const result=scheduleDelayedSleep(session,60,now-1000*seconds,false,'hibernate')
   if(!result.ok)throw Error(result.reason)
   session=result.session
 }
 if(kind==='quiz'){
   // The other prompts are treated as recently used. The core still selects both questions.
   session=startInterrogation(session,questions,questions.slice(0,-2).map(q=>q.id),()=>.3).session
 }
 const coolingProgress=computeCoolingProgress(session,settings,now)
 return {now,settings,schedule,session,stats,coolingProgress,questions,records,inspirations:[],
  daytime,daytimeSummary,nextSnoozeTier:getSnoozeTierPolicy(0),volume:{supported:true,volumePercent:35,muted:kind!=='unload'},
  keyboardHookActive:kind!=='main',canModifyTonight:kind==='main',daytimeRestCompletedAt:null,daytimePromptAlertAt:null,
  lastSettledRecord:null,inspirationsDir:'inspirations/'}
}
api.stage=(kind:string,days=0,seconds=0)=>{
 const View=views[kind],state=makeView(kind,days,seconds)
 flushSync(()=>root.render(<View key={kind} state={state}/>))
 return {streak:state.stats.currentEarlyStreak,late:state.stats.currentLateNightStreak,perfect:state.stats.totalPerfectNights}
}
