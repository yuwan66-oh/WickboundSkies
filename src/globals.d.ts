declare const __VERSION__: string
interface Window {
  wickDesktop?:{toggle:()=>Promise<boolean>;isFull:()=>Promise<boolean>;directory:()=>Promise<string>;notice:(fn:(msg:string)=>void)=>void;pause:(fn:()=>void)=>void;awake:(fn:()=>void)=>void}
}
