import {def,label,legendary,plus,relics} from './catalog'
import {log} from './charter'
import type {Run,Save} from './model'

export const tales=[
 {name:'断桥盲翁',subtitle:'以招换招',text:'桥只剩半截，盲翁却把手伸向对岸。「你袖里最旧的那一式，可还舍得？」他指间夹着三片薄金。',ends:['老人拄杖踏空，脚下竟生出一段新桥。','你回过头，身后只剩三声杖响。']},
 {name:'古窑试火',subtitle:'泥中有凤',text:'窑门一开，泥凤睁了眼。烧窑的姑娘递来一把长钳。「借你一口热气，替我守到釉色转红。」',ends:['掌心留下细细的金纹，那一招也有了温度。','泥凤飞入你的灯中，落下一粒尚红的炭。']},
 {name:'雨夜当铺',subtitle:'一物抵一生',text:'当票上落着前朝的年号。掌柜拢起袖子，笑问你愿典当随身之物，还是一寸将来的寿数。',ends:['旧物一入匣，雨声顿止。柜上多了一件传说中的珍宝。','当票沉入水底，宝光从你指间漫出。']},
 {name:'灵狐借灯',subtitle:'归山一程',text:'白狐在岔路口等了七夜。它衔来一截枯芯，要借灯火送迷路的孩子回山。',ends:['一串小小脚印消失在松林尽头，余火温暖了你的双手。','山中千灯次第亮起，狐尾扫过你的灯芯。']},
 {name:'旧钟残铭',subtitle:'一响渡魂',text:'旧钟沉在水面之上，裂纹间传来两个人的低语。再敲一次，或许能听清他们未说完的名字。',ends:['钟声穿过雨幕，掌中的小铎遥遥应和。','水中倒影站起身来，向你传下一道雷诀。']},
 {name:'枯井问卜',subtitle:'前尘可忘',text:'枯井不见水，只有一只雾鹤啄着签筒。你每念出一段旧事，井里便亮起一颗星。',ends:['往日的一招随风散去。雾鹤向深井投下一枚金签。','井口涌出一点甘泉，照出你走得更远的样子。']},
 {name:'画舫借伞',subtitle:'一伞两岸',text:'船娘将伞往岸边一斜。「江上有条近路。渡资随意，只别让雨沾湿了灯。」',ends:['风压低檐角。伞骨转过一周，船已靠岸。','伞收时，袖底多了一枚温热的玉轮。']},
 {name:'残碑拓印',subtitle:'石上飞龙',text:'熔金在石缝里流动，碑上最后一笔仍是湿的。书生把纸铺平，留给你半方空白。',ends:['拓纸轻如蝉翼，一招却有了两道影子。','书生收起空砚。龙尾一摆，星光自腕下流出。']}
] as const
/** Two distinct detours per act. The permutation is independent of combat RNG. */
export function taleId(r:Pick<Run,'seed'|'lands'|'act'|'path'>,node=r.path.at(-1)!){
 const lap=Math.floor((r.lands??0)/3),z=(r.seed^Math.imul(lap+1,0x45d9f3b))>>>0
 const offset=((z^(z>>>16))>>>0)%8,stride=1+((z>>>8)%4)*2
 return (offset+stride*(((r.act??1)-1)*2+node-13))%8
}
type Price={hp?:number;max?:number;gold?:number;meter?:number;card?:number;relic?:number}
type Gift={card?:number;upgrade?:number;relic?:number;meter?:number;gold?:number;heal?:number;max?:number}
export type Choice={title:string;price:Price;gift:Gift;cost:string;reward:string;blocked:string}
export function choices(r:Run):Choice[]{
 const coin=r.pot-(r.locked??0)
 const common=r.deck.findIndex(i=>!plus(i)&&!def(i).rarity)
 const premium=[...r.deck.keys()].reverse().find(i=>!plus(r.deck[i])&&def(r.deck[i]).rarity>0)??-1
 const upgrade=premium>=0?premium:r.deck.findIndex(i=>!plus(i))
 const last=r.relics.length-1
 const school=84+3*r.role
 const available=relics.map((_,i)=>i).filter(i=>!r.relics.includes(i))
 const legends=available.filter(legendary)
 const relic=(id:number)=>available.includes(id)?id:available.find(i=>i>=42)??available.at(-1)??-1
 const legend=legends[(r.seed+(r.lands??0))%legends.length]??-1
 function trade(title:string,price:Price,gift:Gift):Choice{
   const costs:string[]=[],rewards:string[]=[]
   let blocked=''
   if(price.hp){costs.push('体力 −'+price.hp);if(r.hp<=price.hp)blocked='须留一线生机'}
   if(price.max){costs.push('体力上限 −'+price.max);if(r.max<=price.max)blocked='上限不足'}
   if(price.gold){costs.push('本金 −'+price.gold);if(coin<price.gold)blocked='可用本金不足'}
   if(price.meter){costs.push('狂潮 −'+price.meter);if(r.meter<price.meter)blocked='狂潮不足'}
   if(price.card!=null){
     if(price.card<0||r.deck.length<=5)blocked='须有可舍的凡品和六张牌'
     costs.push('舍去'+(price.card<0?'一张凡品':'「'+label(r.deck[price.card])+'」'))
   }
   if(price.relic!=null){
     if(price.relic<0)blocked='无物可典'
     costs.push('典当「'+(relics[r.relics[price.relic]]?.name??'遗物')+'」')
   }
   if(gift.upgrade!=null){
     if(gift.upgrade<0)blocked='招式均已淬炼'
     rewards.push(gift.upgrade<0?'淬炼一式':'淬炼「'+label(r.deck[gift.upgrade])+'」')
   }
   if(gift.card!=null)rewards.push('习得「'+label(gift.card)+'」')
   if(gift.relic!=null){
     if(gift.relic<0)blocked='已无可取之物'
     rewards.push((legendary(gift.relic)?'传说':'遗物')+'「'+(relics[gift.relic]?.name??'已集齐')+'」')
   }
   if(gift.meter){const n=Math.min(100-r.meter,gift.meter);rewards.push('狂潮 +'+n);if(!n)blocked='狂潮已满'}
   if(gift.gold)rewards.push('本金 +'+gift.gold)
   if(gift.heal){const n=Math.min(r.max-r.hp,gift.heal);rewards.push('体力 +'+n);if(!n&&!gift.gold)blocked='体力已满'}
   if(gift.max)rewards.push('体力及上限 +'+gift.max)
   return {title,price,gift,cost:costs.join(' · '),reward:rewards.join(' · '),blocked}
 }
 switch(taleId(r)){
  case 0:return [trade('以旧换新',{card:common},{card:school}),trade('问绝学',{hp:6},{card:school+2})]
  case 1:return [trade('以身试火',{hp:4},{upgrade}),trade('添柴候凤',{gold:16},{relic:relic(43)})]
  case 2:return [trade('典身外物',{relic:last},{relic:legend}),trade('典一寸光阴',{max:5},{relic:legend})]
  case 3:return [trade('分它半盏',{meter:20},{heal:10,gold:6}),trade('为它买油',{gold:10},{meter:40})]
  case 4:return [trade('执槌叩钟',{hp:5},{relic:relic(42)}),trade('默诵残铭',{gold:15},{card:102})]
  case 5:return [trade('忘却一式',{card:common},{gold:20}),trade('投金求泉',{gold:18},{max:4})]
  case 6:return [trade('撑伞横渡',{gold:12},{card:school+1}),trade('以灯引渡',{meter:25},{relic:relic(44)})]
  default:return [trade('取最后一式',{hp:3},{card:r.deck.at(-1)!}),trade('以金和墨',{gold:21},{relic:relic(46)})]
 }
}
/** Prices and grants are committed as one logged command. No callback or
 * pre-rolled loot is kept alive across a save or a replay seek. */
export function chooseTale(s:Save,index:number){
 const r=s.game
 if(!r||r.stage!=='tale'||r.entry?.tier===undefined||r.taleChoice!==undefined||!Number.isInteger(index))return false
 const choice=choices(r)[index]
 if(!choice||choice.blocked)return false
 const {price:p,gift:g}=choice
 r.taleChoice=index;r.taleGift=choice.reward
 r.hp-=p.hp??0
 r.max-=p.max??0;r.hp=Math.min(r.hp,r.max)
 r.pot-=p.gold??0;r.meter-=p.meter??0
 if(p.card!=null)r.deck.splice(p.card,1)
 if(p.relic!=null)r.relics.splice(p.relic,1)
 if(g.upgrade!=null)r.deck[g.upgrade]+=100
 if(g.card!=null)r.deck.push(g.card)
 if(g.relic!=null)r.relics.push(g.relic)
 r.pot+=g.gold??0;r.meter=Math.min(100,r.meter+(g.meter??0))
 r.max+=g.max??0;r.hp=Math.min(r.max,r.hp+(g.max??0)+(g.heal??0))
 log(r,'tale',index)
 return true
}
