import { tryDemo } from './routes'
for(const role of [0,1]){
 let found=0,loss=false
 for(let seed=20261230;seed<20262100;seed++){
   const m=tryDemo(seed,role)
   if(m.stage==='victory'&&m.ring&&m.rounds>=4&&m.stats.surges&&m.stats.friendly&&(m.jackpot>0||found===0)&&found<4){
     console.log('demo',JSON.stringify(m));found++
   }
   if(!loss&&m.phase>0&&role===0){
     const x=tryDemo(seed,role,true)
     if(x.stage==='defeat'&&x.bossPerc===11){console.log('near loss',JSON.stringify(x));loss=true}
   }
   if(found>=4&&(role===1||loss))break
 }
}
