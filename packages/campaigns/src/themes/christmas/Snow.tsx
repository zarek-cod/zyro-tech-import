import { useEffect, useRef } from 'react';
import type { Campaign } from '../../model';

export function Snow({config}:{config:Campaign['visual']}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current;
    const context=canvas?.getContext('2d');
    if(!canvas||!context||!config.enabled||!config.amount)return;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const phone=matchMedia('(max-width: 640px)');
    let frame=0,last=0,width=0,height=0,visible=true;
    const flakes=Array.from({length:Math.min(config.amount,phone.matches?40:100)},(_,index)=>({
      x:Math.random(),y:Math.random(),depth:.33+Math.random()*.67,phase:Math.random()*Math.PI*2,star:index%11===0,
    }));
    function run(time:number) {
      if(time-last>=28){
        const elapsed=last?Math.min(time-last,50)/1000:0;
        last=time;
        context!.clearRect(0,0,width,height);
        for(const flake of flakes) {
          flake.y=(flake.y+elapsed*flake.depth*config.speed/750)%1;
          flake.x=(flake.x+elapsed*config.drift*flake.depth/2400+1)%1;
          const x=flake.x*width+Math.sin(time/1400+flake.phase)*18*flake.depth;
          const y=flake.y*height;
          const size=(.8+flake.depth*2.5)*config.size/100;
          context!.globalAlpha=flake.depth*config.opacity/100;
          context!.fillStyle=flake.star&&config.sparkles?'#fff4cb':'#eff8ff';
          context!.beginPath();
          if(flake.star&&config.sparkles){
            context!.moveTo(x,y-size*2);context!.lineTo(x+size*.6,y-size*.5);context!.lineTo(x+size*2,y);
            context!.lineTo(x+size*.6,y+size*.5);context!.lineTo(x,y+size*2);context!.lineTo(x-size*.6,y+size*.5);
            context!.lineTo(x-size*2,y);context!.lineTo(x-size*.6,y-size*.5);context!.closePath();
          }else context!.arc(x,y,size,0,2*Math.PI);
          context!.fill();
        }
      }
      frame=requestAnimationFrame(run);
    }
    function update() {
      cancelAnimationFrame(frame);last=0;
      context!.clearRect(0,0,width,height);
      if(!reduce.matches&&!document.hidden&&visible&&(phone.matches?config.mobile:config.desktop))frame=requestAnimationFrame(run);
    }
    const resize=new ResizeObserver(()=>{
      width=canvas.clientWidth;height=canvas.clientHeight;
      const resolution=Math.min(1.5,devicePixelRatio||1);
      canvas.width=Math.ceil(width*resolution);canvas.height=Math.ceil(height*resolution);
      context.setTransform(resolution,0,0,resolution,0,0);update();
    });
    const intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;update();});
    resize.observe(canvas);intersection.observe(canvas);
    [reduce,phone].forEach(media=>media.addEventListener('change',update));
    document.addEventListener('visibilitychange',update);
    return()=>{
      resize.disconnect();intersection.disconnect();cancelAnimationFrame(frame);
      [reduce,phone].forEach(media=>media.removeEventListener('change',update));
      document.removeEventListener('visibilitychange',update);
    };
  },[config]);
  return <canvas ref={ref} className="christmas-snow" aria-hidden="true"/>;
}
