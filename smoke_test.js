'use strict';
const {spawn}=require('node:child_process');
const port=Number(process.env.TEST_PORT||18989);
const child=spawn(process.execPath,['server.js'],{cwd:__dirname,env:{...process.env,PORT:String(port)},stdio:'ignore'});
const base=`http://127.0.0.1:${port}`;const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function req(route,{token,body,method}={}){const r=await fetch(base+route,{method:method||(body?'POST':'GET'),headers:{...(body?{'content-type':'application/json'}:{}),...(token?{'x-session':token}:{})},body:body?JSON.stringify(body):undefined});const d=await r.json();return {status:r.status,...d}}
(async()=>{try{let h;for(let i=0;i<40;i++){try{h=await req('/api/health');if(h.ok)break}catch{}await sleep(100)}if(!h?.ok||h.version!=='1.4.0')throw Error('health/version failed');
const a=await req('/api/auth/guest',{body:{name:'اختبار إصدار 1 أ '+Date.now()}}),b=await req('/api/auth/guest',{body:{name:'اختبار إصدار 1 ب '+Date.now()}});if(!a.ok||!b.ok)throw Error('guest auth failed');
const p=await req('/api/profile',{token:a.token});if(!p.ok||typeof p.profile.matches!=='number'||typeof p.profile.wins!=='number')throw Error('profile endpoint failed');
const room=await req('/api/room/create',{token:a.token,body:{}});if(!room.ok)throw Error('room create failed');const join=await req('/api/room/join',{token:b.token,body:{code:room.room.code}});if(!join.ok)throw Error('room join failed');
const summon=await req('/api/duel/action',{token:a.token,body:{action:'summon',cardIndex:0}});if(!summon.ok)throw Error('summon failed');
// End turn repeatedly, allowing both players to draw and finish via deck exhaustion.
let current=a.token;for(let i=0;i<90;i++){const st=await req('/api/room/state',{token:current});if(!st.ok)throw Error('state failed');if(st.duel.phase==='finished')break;const turnToken=st.duel.turn===st.duel.you?current:(current===a.token?b.token:a.token);const act=await req('/api/duel/action',{token:turnToken,body:{action:'end'}});if(!act.ok&&act.status!==409)throw Error('end turn failed: '+act.error);current=turnToken===a.token?b.token:a.token;}
const fs=await req('/api/fusions',{token:a.token});if(!fs.ok||fs.count!==20||fs.recipes.length!==20)throw Error('fusion guide failed');
const cards=await req('/api/cards',{token:a.token});const names=new Set(cards.cards.map(c=>c.name));if(fs.recipes.some(r=>!names.has(r.a)||!names.has(r.b)))throw Error('fusion recipe references unknown card');
const lb=await req('/api/leaderboard',{token:a.token});if(!lb.ok||!Array.isArray(lb.leaderboard))throw Error('leaderboard failed');
const aiPlayer=await req('/api/auth/guest',{body:{name:'اختبار الذكاء '+Date.now()}});if(!aiPlayer.ok)throw Error('AI guest auth failed');const ai=await req('/api/match/ai',{token:aiPlayer.token,body:{}});if(!ai.ok||ai.duel.players[1].name!=='المبارز الآلي')throw Error('AI match creation failed');const first=await req('/api/duel/action',{token:aiPlayer.token,body:{action:'end'}});if(!first.ok||first.duel.turn!==first.duel.you)throw Error('AI turn did not return to player');if(!first.duel.log.some(x=>x.includes('الخصم الآلي')))throw Error('AI did not take a turn');console.log('PASS v1.4 health, profile, rooms, duel actions, fusion recipes, leaderboard and AI training match');
}catch(e){console.error('FAIL',e.message);process.exitCode=1}finally{child.kill()}})();
