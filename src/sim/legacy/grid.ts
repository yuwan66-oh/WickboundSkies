/** A cell is y * 7 + x. The sentinel -1 never wraps to a neighbouring row. */
export const N = 7, cells = Array.from({length:N*N},(_,i)=>i)
export const X = (i:number) => i % N
export const Y = (i:number) => Math.floor(i/N)
export const xy = (x:number,y:number) => x<0 || y<0 || x>=N || y>=N ? -1 : y*N+x
export const inside = (p:number) => Number.isInteger(p) && p>=0 && p<N*N
export const dist = (a:number,b:number) => Math.abs(X(a)-X(b))+Math.abs(Y(a)-Y(b))
export const ring = (p:number) => Math.min(X(p),Y(p),N-1-X(p),N-1-Y(p))
export type Dir = readonly [number,number]
export const axes:Dir[]=[[1,0],[0,1],[-1,0],[0,-1]]
export function dir(a:number,b:number):Dir{
  const x=X(b)-X(a), y=Y(b)-Y(a)
  return Math.abs(x)>=Math.abs(y)?[Math.sign(x)||1,0]:[0,Math.sign(y)]
}
export const step=(p:number,d:Dir,k=1)=>xy(X(p)+d[0]*k,Y(p)+d[1]*k)
export const near=cells.map(i=>axes.map(d=>step(i,d)).filter(inside))
export const cross=(p:number)=>[p,...near[p]]
export const zone=(p:number,r=1)=>cells.filter(c=>dist(c,p)<=r)
export function line(p:number,d:Dir,k=N){
  const path:number[]=[]
  for(let j=1;j<=k;j++){const a=step(p,d,j);if(a<0)break;path.push(a)}
  return path
}
export const ISO={x:800,y:352,w:150,h:74}
export function iso(p:number){
  return {x:ISO.x+(X(p)-Y(p))*ISO.w/2,y:ISO.y+(X(p)+Y(p)-6)*ISO.h/2}
}
export function pickCell(x:number,y:number){
  const x1=(x-ISO.x)/ISO.w,y1=(y-ISO.y)/ISO.h
  return xy(Math.floor(3.5+x1+y1),Math.floor(3.5+y1-x1))
}
export function rand(s:{rng:number}){
  let z=s.rng||0x9E3779B9
  z^=z<<13;z^=z>>>17;z^=z<<5
  s.rng=z>>>0
  return s.rng/4294967296
}
export function shuffled<T>(s:{rng:number},a:T[]):T[]{
  const b=a.slice()
  for(let i=b.length-1;i>0;i--){const j=Math.floor(rand(s)*(i+1));[b[i],b[j]]=[b[j],b[i]]}
  return b
}
