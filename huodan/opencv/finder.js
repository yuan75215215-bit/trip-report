/* 找纸边的帮手，在后台跑，不卡画面。照片只在这台手机里处理。
   OpenCV 5.0.0（Apache-2.0，见同一文件夹的 LICENSE） */
importScripts('opencv.js');
const ready=Promise.resolve(self.cv).then(c=>{postMessage({ready:1});return c}).catch(e=>postMessage({fail:String(e)}));
const got={};
onmessage=async e=>{const m=e.data,C=await ready;if(!C)return;
  try{
    if(m.im){for(const k in got)delete got[k];got[m.id]=cvCorners(C,m.im)}
    else if(m.id in got){const r=got[m.id];postMessage({id:m.id,q:r&&r.q,mine:r?r.rate(r.q):0,old:r?r.rate(m.old):0})}
  }catch(x){postMessage({id:m.id,q:null,err:String(x)})}};
// 用 OpenCV 帮忙找纸的四条边：先找出画面里所有长直线，再挑“四条边都看得出来”的那张纸
function cvCorners(C,im,dbg){const a=cvLook(C,im,0,dbg),L=[a];if(a.col>=.03)L.push(cvLook(C,im,1,dbg));
  let best=null;for(const z of L)if(z.q&&(!best||z.score>best.score))best=z;const rate=q=>Math.max(...L.map(z=>z.rateQ(q)));
  return best?{...best,rate}:null} // rate(四个角)：给任意四个角打分，用来和网页自带的方法互相核对
function cvLook(C,im,ch,dbg){let col=0;
  const LONG=800,k=Math.max(1,Math.max(im.w,im.h)/LONG),w=Math.round(im.w/k),h=Math.round(im.h/k),del=[],M=(...a)=>{const m=new C.Mat(...a);del.push(m);return m};
  try{
    const g8=M(h,w,C.CV_8UC1);{ // 缩小成灰度（按块平均，去掉噪点）
      const o=g8.data,d=im.d,f=new Float32Array(w*h);for(let y=0;y<h;y++){const y0=(y*k)|0,y1=Math.max(y0+1,Math.min(im.h,((y+1)*k)|0));for(let x=0;x<w;x++){const x0=(x*k)|0,x1=Math.max(x0+1,Math.min(im.w,((x+1)*k)|0));let s=0,n=0;for(let v=y0;v<y1;v++)for(let u=x0;u<x1;u++){const p=(v*im.w+u)*4;const L=.3*d[p]+.59*d[p+1]+.11*d[p+2],m=Math.min(d[p],d[p+1],d[p+2]);s+=ch?m:L;if(!(y&7)&&!(x&7))col+=(L-m)/Math.max(L,20)>.09?64/((x1-x0)*(y1-y0)):0;n++}f[y*w+x]=s/n}}col/=w*h;const z=Float32Array.from(f.filter((_,i)=>i%37==0)).sort(),gain=Math.max(1,Math.min(6,225/Math.max(20,z[z.length*.97|0])));for(let i=0;i<f.length;i++)o[i]=Math.min(255,f[i]*gain+.5)}
    const all=[];
    const noText=M();{const K=C.getStructuringElement(C.MORPH_ELLIPSE,new C.Size(9,9));del.push(K);C.morphologyEx(g8,noText,C.MORPH_CLOSE,K)}
    for(const[src,sg,lo,hi]of[[g8,1.1,40,110],[g8,1.6,14,36],[g8,2.4,7,16],[noText,1.5,30,80],[noText,2,8,18]]){const b=M(),e=M(),l=M();C.GaussianBlur(src,b,new C.Size(0,0),sg,sg,C.BORDER_REPLICATE);C.Canny(b,e,lo,hi,3,true);C.HoughLinesP(e,l,1,Math.PI/360,Math.round(LONG*.06),LONG*.09,LONG*.02);
      const a=l.data32S;for(let i=0;i<l.rows*l.cols*(a.length/(l.rows*l.cols)|0);i+=4){const[x1,y1,x2,y2]=[a[i],a[i+1],a[i+2],a[i+3]];all.push([x1,y1,x2,y2,Math.hypot(x2-x1,y2-y1)])}}
    // 合并同一条直线上的线段。横线记成 y=c+s*x，竖线记成 x=c+s*y（以画面中心为原点）
    const cx=w/2,cy=h/2,fam=[[],[]];
    for(const[x1,y1,x2,y2,L]of all){const v=Math.abs(y2-y1)>Math.abs(x2-x1)?1:0,d=v?y2-y1:x2-x1,s=(v?x2-x1:y2-y1)/d;const c=v?(x1+x2)/2-cx-s*((y1+y2)/2-cy):(y1+y2)/2-cy-s*((x1+x2)/2-cx),m=v?(y1+y2)/2-cy:(x1+x2)/2-cx;fam[v].push({s,c,L,m})}
    const img=(()=>{const b=M(),f=M();C.GaussianBlur(g8,b,new C.Size(0,0),.8,.8,C.BORDER_REPLICATE);b.convertTo(f,C.CV_32F);return Float32Array.from(f.data32F)})();
    const px=(x,y)=>{if(x<0||y<0||x>w-1.01||y>h-1.01)return-1;const i=x|0,j=y|0,a=x-i,b=y-j,p=j*w+i;return(img[p]*(1-a)+img[p+1]*a)*(1-b)+(img[p+w]*(1-a)+img[p+w+1]*a)*b};
    const ST=2,WN=5;
    // 沿着直线一段一段看：两边亮度差多少（纸和桌面），中间有没有一条细影子
    function look(l,v){const N=(v?h:w)/ST|0,q=Math.sqrt(1+l.s*l.s),OFF=[-9,-7,-5,-3,-2,-1,0,1,2,3,5,7,9,-38,-28,28,38],P=OFF.map(()=>new Float32Array(N)),ok=new Uint8Array(N);
      for(let i=0;i<N;i++){const t=i*ST-(v?cy:cx),c=l.c+l.s*t;ok[i]=1;for(let j=0;j<OFF.length;j++){const o=OFF[j]*q,X=v?c+o+cx:t+cx,Y=v?t+cy:c+o+cy,z=px(X,Y);if(z<0){if(j<13)ok[i]=0;P[j][i]=j<13?0:-1e6}else P[j][i]=z}}
      const S=P.map(a=>{const c=new Float32Array(N+1);for(let i=0;i<N;i++)c[i+1]=c[i]+a[i];return c}),cok=new Float32Array(N+1);for(let i=0;i<N;i++)cok[i+1]=cok[i]+ok[i];
      const ev=new Float32Array(N+1),pos=new Float32Array(N+1),neg=new Float32Array(N+1),out=new Float32Array(N+1);
      for(let i=0;i<N;i++){const a=Math.max(0,i-WN),b=Math.min(N,i+WN+1);let e=0,st=0,o=1;if(cok[b]-cok[a]==b-a){o=0;const m=OFF.map((_,j)=>(S[j][b]-S[j][a])/(b-a)),A=(m[2]+m[3])/2,B=(m[9]+m[10])/2,base=Math.max(A,B,12),mid=Math.min(m[5],m[6],m[7]);const step=(B-A)/base,far=((m[10]+m[11]+m[12])-(m[0]+m[1]+m[2]))/3/base,thin=(Math.min(A,B)-mid)/base;
          e=Math.max(0,Math.min(1,(Math.max(Math.abs(step),thin)-.012)/.035));st=Math.sign(step)==Math.sign(far)?(Math.abs(far)<Math.abs(step)?far:step):0;
          if(Math.abs(step)>.3){const In=Math.max(A,B),o=step>0?Math.max(m[13],m[14]):Math.max(m[15],m[16]);if(o>.82*In)st=0}}
        ev[i+1]=ev[i]+e;out[i+1]=out[i]+o;pos[i+1]=pos[i]+Math.max(0,Math.min(1,st/.03));neg[i+1]=neg[i]+Math.max(0,Math.min(1,-st/.03))}
      l.ev=ev;l.pos=pos;l.neg=neg;l.out=out;l.N=N;return l}
    const rng=(a,i,j)=>a[j]-a[i],R=[0,1].map(v=>{const n=(v?h:w)/2,L=fam[v].sort((a,b)=>b.L-a.L),G=[];
      for(const l of L){if(Math.abs(l.s)>.62)continue;const t=G.find(z=>Math.max(Math.abs(z.c-l.c+(z.s-l.s)*-n*.8),Math.abs(z.c-l.c+(z.s-l.s)*n*.8))<5||(Math.abs(z.c+z.s*l.m-l.c-l.s*l.m)<2.5&&Math.abs(z.s-l.s)<.035));if(t){t.L+=l.L}else if(G.length<400)G.push({...l})}
      G.sort((a,b)=>b.L-a.L);const Z=G.slice(0,220).map(l=>look(l,v));for(const l of Z){let b=0;for(const a of[l.pos,l.neg]){const m=Math.round(l.N*.3);for(let i=0;i+m<=l.N;i+=6)b=Math.max(b,a[i+m]-a[i])+0}l.g=Math.max(rng(l.pos,0,l.N),rng(l.neg,0,l.N))+b}
      const E=[...Z].sort((a,b)=>b.g-a.g).slice(0,34);for(const l of Z){if(E.length>=42)break;if(!E.includes(l))E.push(l)}for(const c of[-1,1])E.push({s:0,c:c*((v?w:h)/2-1),rim:c,L:0});return E});
    const side=(l,v,a,b,inside)=>{ // a..b：这条边从哪到哪；inside=+1 表示纸在坐标变大的那一侧
      if(l.rim)return l.rim==-inside?{e:.62,st:.5,x:0,dk:.5,xd:0}:null;const o=v?cy:cx,i=Math.max(0,Math.round((a+o)/ST)),j=Math.min(l.N,Math.round((b+o)/ST));if(j-i<8)return null;const n=j-i,x=Math.max(4,Math.round(n*.09)),i0=Math.max(0,i-x-3),i1=Math.max(0,i-3),j0=Math.min(l.N,j+3),j1=Math.min(l.N,j+x+3);
      const one=sg=>[rng(sg,i,j)/n,(i1>i0?rng(sg,i0,i1)/(i1-i0):0)*.5+(j1>j0?rng(sg,j0,j1)/(j1-j0):0)*.5],[st,x2]=one(inside>0?l.pos:l.neg),[dk,xd]=one(inside>0?l.neg:l.pos);return{e:(rng(l.ev,i,j)+.55*rng(l.out,i,j))/n,st,x:x2,dk,xd}};
    let best=null,second=null;const H=R[0],V=R[1],top=[];
    const X=(a,b)=>{const y=(a.c+a.s*b.c)/(1-a.s*b.s);return[b.c+b.s*y,y]}; // 横线 a 和竖线 b 的交点
    const rate=(A,W,B,U)=>{const p=[X(A,U),X(A,W),X(B,W),X(B,U)];if(p.some(z=>Math.abs(z[0])>cx+w*.02||Math.abs(z[1])>cy+h*.02))return null;if(p[1][0]-p[0][0]<w*.2||p[2][0]-p[3][0]<w*.2||p[3][1]-p[0][1]<h*.2||p[2][1]-p[1][1]<h*.2)return null;
        let ar=0;for(let i=0;i<4;i++){const n=p[(i+1)%4];ar+=p[i][0]*n[1]-p[i][1]*n[0]}ar=ar/2/(w*h);if(ar<.12)return null;
        const s=[side(A,0,p[0][0],p[1][0],1),side(W,1,p[1][1],p[2][1],-1),side(B,0,p[3][0],p[2][0],-1),side(U,1,p[0][1],p[3][1],1)];if(s.some(z=>!z))return null;
        const e=s.map(z=>z.e),mn=Math.min(...e);if(mn<.35)return null;const me=(e[0]+e[1]+e[2]+e[3])/4;
        // 对边差太多、角太歪都不像一张纸
        let bad=0;for(let i=0;i<4;i++){const a=p[(i+3)%4],b=p[(i+1)%4],u=[a[0]-p[i][0],a[1]-p[i][1]],v=[b[0]-p[i][0],b[1]-p[i][1]];bad=Math.max(bad,Math.abs(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v)))}if(bad>.5)return null;
        if(s[0].dk+s[1].dk+s[2].dk+s[3].dk>1.15*(s[0].st+s[1].st+s[2].st+s[3].st))for(const z of s){z.st=z.dk*.95;z.x=z.xd}
        const st=(s[0].st+s[1].st+s[2].st+s[3].st)/4,ms=Math.min(s[0].st,s[1].st,s[2].st,s[3].st),x=(s[0].x+s[1].x+s[2].x+s[3].x)/4;
        const v=(.55*me+.45*mn)*(.62+.28*st+.10*ms)*(1-.5*x)*(1-.55*Math.max(0,bad-.1))*(.62+.38*Math.min(1,ar/.6));
        return{v,p,e,st,x,ar,s,L:[A,W,B,U]}};
    const room=()=>{if(top.length>4000){top.sort((a,b)=>b.v-a.v);top.length=80}};
    for(const A of H)for(const B of H){if(A===B||A.c>=B.c-h*.2)continue;for(const U of V)for(const W of V){if(U===W||U.c>=W.c-w*.2)continue;const t=rate(A,W,B,U);if(t){top.push(t);room()}}}
    const rateQ=q=>{const p=q.map(z=>[z[0]/k-.5-cx,z[1]/k-.5-cy]),line=(P,Q2,v)=>{const m=v?0:1,lim=v?cx:cy;for(const c of[-1,1])if(Math.abs(P[m]-c*lim)<4&&Math.abs(Q2[m]-c*lim)<4)return{s:0,c:c*(lim-1),rim:c,L:0};let B=null;
        for(let d=-3;d<=3;d++)for(let e=-3;e<=3;e++){const a=v?[P[0]+d,P[1]]:[P[0],P[1]+d],b=v?[Q2[0]+e,Q2[1]]:[Q2[0],Q2[1]+e],s=v?(b[0]-a[0])/(b[1]-a[1]):(b[1]-a[1])/(b[0]-a[0]),l=look({s,c:v?a[0]-s*a[1]:a[1]-s*a[0],L:0},v),z=side(l,v,v?a[1]:a[0],v?b[1]:b[0],1),y=side(l,v,v?a[1]:a[0],v?b[1]:b[0],-1),g=z&&y?z.e+Math.max(z.st,y.st):0;if(!B||g>B.g)B={g,l}}return B.l};
      const t=rate(line(p[0],p[1],0),line(p[1],p[2],1),line(p[3],p[2],0),line(p[0],p[3],1));return t?t.v:0};
    if(!top.length)return{col,rateQ};top.sort((a,b)=>b.v-a.v);
    const soft=(()=>{const b=M(),f=M();C.GaussianBlur(noText,b,new C.Size(0,0),1,1,C.BORDER_REPLICATE);b.convertTo(f,C.CV_32F);return Float32Array.from(f.data32F)})();
    const sx=(x,y)=>{x=x+cx+.5|0;y=y+cy+.5|0;return x<0||y<0||x>=w||y>=h?-1:soft[y*w+x]};
    const apart=(a,b)=>Math.max(...a.p.map((z,i)=>Math.hypot(z[0]-b.p[i][0],z[1]-b.p[i][1]))),pick=n=>{const o=[];for(const t of top){if(o.every(z=>apart(z,t)>12))o.push(t);if(o.length>=n)break}return o};
    for(let round=0;round<2;round++){const more=[];for(const t of pick(10))for(let i=0;i<4;i++){const v=i%2,p=t.p,a=p[[0,1,3,0][i]],b=p[[1,2,2,3][i]],a2=p[[3,0,0,1][i]],b2=p[[2,3,1,2][i]],La=Math.hypot(a[0]-a2[0],a[1]-a2[1]),Lb=Math.hypot(b[0]-b2[0],b[1]-b2[1]),ua=[(a[0]-a2[0])/La,(a[1]-a2[1])/La],ub=[(b[0]-b2[0])/Lb,(b[1]-b2[1])/Lb],far=Math.max(La,Lb)*.75,cand=[];
        for(let da=-20;da<far;da+=3)for(let dd=-24;dd<=24;dd+=3){const db=da+dd,P=[a[0]+ua[0]*da,a[1]+ua[1]*da],Q2=[b[0]+ub[0]*db,b[1]+ub[1]*db];if(Math.abs(P[0])>cx||Math.abs(P[1])>cy||Math.abs(Q2[0])>cx||Math.abs(Q2[1])>cy)continue;const L=Math.hypot(Q2[0]-P[0],Q2[1]-P[1]);let nx=-(Q2[1]-P[1])/L,ny=(Q2[0]-P[0])/L;if(nx*ua[0]+ny*ua[1]<0){nx=-nx;ny=-ny}
          let g=0,n=0;for(let q=6;q<L-6;q+=5){const x=P[0]+(Q2[0]-P[0])*q/L,y=P[1]+(Q2[1]-P[1])*q/L,I=sx(x-nx*2.5,y-ny*2.5),O=sx(x+nx*2.5,y+ny*2.5);n++;if(I<0||O<0)continue;const z=(I-O)/Math.max(I,O,12)/.025;g+=z>1?1:z<-1?-1:z}g=Math.abs(g)/n;if(g>.42)cand.push({g,P,Q2,m:da+dd/2})}
        cand.sort((x,y)=>y.g-x.g);const kept=[];for(const c of cand){if(kept.every(z=>Math.abs(z.m-c.m)>9))kept.push(c);if(kept.length>5)break}
        for(const c of kept){const[P,Q2]=[c.P,c.Q2],s=v?(Q2[0]-P[0])/(Q2[1]-P[1]):(Q2[1]-P[1])/(Q2[0]-P[0]),l=look({s,c:v?P[0]-s*P[1]:P[1]-s*P[0],L:0},v),L=[...t.L];L[i]=l;const z=rate(...L);if(z)more.push(z)}}
      top.push(...more);top.sort((a,b)=>b.v-a.v)}
    best=top[0];
    const far=(a,b)=>Math.max(...a.p.map((z,i)=>Math.hypot(z[0]-b.p[i][0],z[1]-b.p[i][1])));second=top.find(t=>far(t,best)>.04*LONG);
    // 每条边再精确贴到真正的边缘上
    const fine=best.L.map((l,i)=>{if(l.rim)return l;const v=i%2,q=Math.sqrt(1+l.s*l.s),p=best.p,a=[p[0][0],p[1][1],p[3][0],p[0][1]][i],b=[p[1][0],p[2][1],p[2][0],p[3][1]][i],ins=i==0||i==3?1:-1,T=[],O=[];
      const at=(t,o)=>{const c=l.c+l.s*t+o*q;return px(v?c+cx:t+cx,v?t+cy:c+cy)};for(let t=a+(b-a)*.03;t<b-(b-a)*.03;t+=6){let bs=0,bo=0;for(let o=-6;o<=6;o+=.5){let A=0,B=0,n=0;for(let z=-6;z<=6;z+=2){const u=at(t+z,o-1.2*ins),y=at(t+z,o+1.2*ins);if(u<0||y<0)continue;A+=u;B+=y;n++}if(!n)continue;const d=Math.abs(B-A)/n/Math.max(12,A/n,B/n);if(d>bs){bs=d;bo=o}}if(bs>.02){T.push(t);O.push(bo*q)}}
      if(T.length<8)return l;let B=null,bn=-1;for(let r=0;r<120;r++){const i=(r*7919)%T.length,j=(r*104729+(T.length>>1))%T.length;if(Math.abs(T[i]-T[j])<(b-a)*.3)continue;const s=(O[j]-O[i])/(T[j]-T[i]),c=O[i]-s*T[i];let n=0;for(let m=0;m<T.length;m++)if(Math.abs(O[m]-c-s*T[m])<1)n++;if(n>bn){bn=n;B=[s,c]}}if(!B||bn<T.length*.3)return l;
      let S=0,St=0,Stt=0,So=0,Sto=0;for(let m=0;m<T.length;m++)if(Math.abs(O[m]-B[1]-B[0]*T[m])<1.2){S++;St+=T[m];Stt+=T[m]*T[m];So+=O[m];Sto+=T[m]*O[m]}const D=S*Stt-St*St,s=(S*Sto-St*So)/D,c=(So-s*St)/S;return{s:l.s+s,c:l.c+c}});
    const Q=[X(fine[0],fine[3]),X(fine[0],fine[1]),X(fine[2],fine[1]),X(fine[2],fine[3])].map(z=>[Math.max(0,Math.min(im.w,(z[0]+cx+.5)*k)),Math.max(0,Math.min(im.h,(z[1]+cy+.5)*k))]);
    return{q:Q,col,ch,rateQ,score:best.v,gap:second?best.v-second.v:best.v,e:best.e,st:best.st,x:best.x,ar:best.ar,nl:[H.length,V.length],alt:dbg&&second?second.p.map(z=>[(z[0]+cx)*k,(z[1]+cy)*k]):null}
  }finally{for(const m of del)m.delete()}}
