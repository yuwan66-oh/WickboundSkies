import {btn,icon} from './art'
import type {Reel} from '../sim'
export function transport(reel:Reel,running:boolean,rate:number){
 return `<div class="transport">
  ${btn('prevBattle',icon('ArrowLeft')+' 上场','',reel.index?'':'disabled')}
  ${btn('prevStep','上一步','',reel.index?'':'disabled')}
  ${btn('runTape',running?'暂停':reel.index===reel.length?'重播':'播放','tape-toggle')}
  ${btn('nextStep','下一步','',reel.index===reel.length?'disabled':'')}
  ${btn('nextBattle','下场 '+icon('ArrowRight'),'',reel.index===reel.length?'disabled':'')}
  <label><span>${reel.captions[reel.index]}</span><input id="scrub" aria-label="回放位置" type="range" step="1" min="0" max="${reel.length}" value="${reel.index}"></label>
  <b>${reel.index} / ${reel.length}</b>
  ${btn('rate',rate+' ×')}
  ${btn('stopTape',icon('X')+' 结束回看')}
 </div>`
}
