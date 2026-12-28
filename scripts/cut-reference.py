import cv2,numpy as np,os,json
R='raw/';C='cut/';man={}
def rd(n):return cv2.imread(R+n+'.jpg')
def bgmask(im,black,t):
    a=im.astype(np.int16);mn,mx=a.min(2),a.max(2)
    ok=(mx<t) if black else ((mn>t)&(mx-mn<14))
    n,l=cv2.connectedComponents(ok.astype(np.uint8),connectivity=4)
    e=np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]]);return np.isin(l,e[e>0])
def alpha(im,black=False,t=236,shadow=True):
    bg=bgmask(im,black,t)
    if not black and shadow:                       # мягкая тень под предметом: светлая, серая, продолжает фон
        a=im.astype(np.int16);mn,mx=a.min(2),a.max(2);soft=(mn>168)&(mx-mn<13)
        g=cv2.Laplacian(cv2.GaussianBlur(cv2.cvtColor(im,cv2.COLOR_BGR2GRAY),(0,0),1.2).astype(np.float32),cv2.CV_32F)
        soft&=np.abs(g)<2.2;h=im.shape[0]
        ys=np.where(~bg)[0];lim=ys.min()+(ys.max()-ys.min())*.55
        n,l=cv2.connectedComponents((soft|bg).astype(np.uint8),connectivity=4);lab=np.unique(l[bg]);ext=np.isin(l,lab[lab>0]);ext[:int(lim)]=False;bg|=ext
    fg=(~bg).astype(np.uint8);fg=cv2.morphologyEx(fg,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    n,l,s,_=cv2.connectedComponentsWithStats(fg);big=max(s[1:,4]);keep=np.zeros_like(fg)
    for i in range(1,n):
        if s[i,4]>big*.0006+30:keep[l==i]=1
    er=cv2.erode(keep,np.ones((3,3),np.uint8));return cv2.GaussianBlur(er.astype(np.float32),(0,0),.9)
def compose(im,al,black=False):
    f=im.astype(np.float32);core=(al>.97).astype(np.uint8)            # цвет края берём изнутри
    d,lab=cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    idx=np.zeros(lab.max()+1,np.int64);ii=np.where(core.ravel()==1)[0];idx[lab.ravel()[ii]]=ii
    src=f.reshape(-1,3)[idx[lab.ravel()]].reshape(f.shape);f=np.where((al<.97)[...,None],src,f)
    return np.dstack([f,al*255]).clip(0,255).astype(np.uint8)
def save(n,rgba,pad=4):
    y,x=np.where(rgba[...,3]>8);h,w=rgba.shape[:2];y0,y1,x0,x1=max(0,y.min()-pad),min(h,y.max()+pad),max(0,x.min()-pad),min(w,x.max()+pad)
    o=rgba[y0:y1,x0:x1];cv2.imwrite(C+n+'.png',o);man[n]=[o.shape[1],o.shape[0]];return o
def split(n,names,rgba,rows):
    a=(rgba[...,3]>40).astype(np.uint8);k=cv2.dilate(a,np.ones((9,9),np.uint8));c,l,s,m=cv2.connectedComponentsWithStats(k)
    b=sorted(range(1,c),key=lambda i:-s[i,4])[:len(names)];b.sort(key=lambda i:(int(m[i][1]>rgba.shape[0]/2) if rows==2 else 0,m[i][0]))
    for i,nm in zip(b,names):
        # мелкие соседи (капли волны) — к ближайшему крупному
        q=np.isin(l,[j for j in range(1,c) if j==i or (j not in b and min(b,key=lambda z:np.hypot(*(m[z]-m[j])))==i)]);o=rgba.copy();o[...,3]=np.where(q,o[...,3],0);save(nm,o)
def holes(im,al,black=False,amin=120):
    a=im.astype(np.int16);ok=(a.max(2)<20) if black else (a.min(2)>246)
    n,l,s,_=cv2.connectedComponentsWithStats((ok&(al>.9)).astype(np.uint8),connectivity=4);h=np.zeros(al.shape,np.uint8)
    for i in range(1,n):
        if s[i,4]>amin:h[l==i]=1
    h=cv2.dilate(h,np.ones((5,5),np.uint8));return al*(1-cv2.GaussianBlur(h.astype(np.float32),(0,0),.9))
def cry(im):
    f=im.astype(np.float32);mx=f.max(2);sil=alpha(im,True,16);y=np.where(sil>.5)[0];cut=y.max()-(y.max()-y.min())*.19;yy=np.mgrid[:f.shape[0],:f.shape[1]][0]
    core=(mx>70).astype(np.uint8);core=cv2.morphologyEx(core,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8));core=cv2.GaussianBlur(cv2.erode(core,np.ones((3,3),np.uint8)).astype(np.float32),(0,0),1.)
    rock=sil*np.clip((yy-cut)/14,0,1);al=np.maximum(np.maximum(core*sil,rock),np.clip((mx-8)/247,0,1)*(sil>0));rgb=np.where((np.maximum(core,rock)>.6)[...,None],f,f/np.maximum(al,.03)[...,None]);return np.dstack([rgb.clip(0,255),al*255]).astype(np.uint8)
for n in['furnace','hatch','b_workshop','b_cottage','b_cafe','b_lighthouse','otter']:
    im=rd(n);save(n,compose(im,alpha(im)))
im=rd('lift');save('lift',compose(im,holes(im,alpha(im))))
im=rd('stones');split('stones',['stone_round','stone_wide','stone_tall','stone_tri','stone_small','stone_big'],compose(im,alpha(im)),2)
im=rd('icons_1');split('icons',['ic_coin','ic_glass','ic_shovel','ic_tide','ic_cork','ic_sieve'],compose(im,holes(im,alpha(im))),2)
im=rd('glass_done');split('gd',['glass_vase','glass_jar','glass_flask','glass_lantern'],compose(im,holes(im,alpha(im,True,26),True)),1)
im=rd('crystals');split('cr',['cr_purple','cr_blue','cr_teal','cr_pink'],cry(im),1)
# пустое стекло: прозрачность по яркости
im=rd('vessels_empty').astype(np.float32);al=np.clip((im.max(2)-9)/246,0,1);sil=alpha(rd('vessels_empty'),True,20);al*=(sil>.02);rgb=im/np.maximum(al,.02)[...,None]
split('v',['v_vase','v_jar','v_flask','v_tumbler'],np.dstack([rgb.clip(0,255),al*255]).astype(np.uint8),1) if 0 else None
full=np.dstack([rgb.clip(0,255),al*255]).astype(np.uint8);k=(sil>.5).astype(np.uint8);k=cv2.morphologyEx(k,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8));c,l,s,m=cv2.connectedComponentsWithStats(k);b=sorted(sorted(range(1,c),key=lambda i:-s[i,4])[:4],key=lambda i:m[i][0])
for i,nm in zip(b,['v_tumbler','v_vase','v_jar','v_bowl']):
    q=(l==i).astype(np.uint8);cs,_=cv2.findContours(q,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);q=cv2.drawContours(np.zeros_like(q),cs,-1,1,-1)
    x,y,w,h=s[i][:4];o=full.copy();o[...,3]=o[...,3]*q;cv2.imwrite(C+nm+'.png',o[y-3:y+h+3,x-3:x+w+3]);cv2.imwrite(C+nm+'.shape.png',(q*255)[y-3:y+h+3,x-3:x+w+3]);man[nm]=[int(w)+6,int(h)+6]
# бесшовные текстуры
def tile(n,crop,ov=150):
    f=rd(n).astype(np.float32)[crop];lo=cv2.GaussianBlur(f,(0,0),90);f=f-lo*.8+lo.mean((0,1))*.8
    for _ in range(2):
        L=f.shape[0]-ov;w=np.linspace(0,1,ov)[:,None,None];w=w*w*(3-2*w);o=f[:L].copy();o[:ov]=f[:ov]*w+f[L:L+ov]*(1-w);f=o.transpose(1,0,2)
    if n=='tex_sand':
        g=f.mean(2,keepdims=True);f=(g+(f-g)*1.28)*np.array([.80,.89,1.0])
    cv2.imwrite(C+n+'.png',f.clip(0,255).astype(np.uint8));man[n]=[f.shape[1],f.shape[0]]
tile('tex_sand',np.s_[:1180]);tile('tex_deep',np.s_[20:20+640+150])
im=rd('sky');cv2.imwrite(C+'sky.png',im);man['sky']=[im.shape[1],im.shape[0]]
# маски окон
for n in['b_workshop','b_cottage','b_cafe','b_lighthouse']:
    q=cv2.imread(C+n+'.png',-1);h=cv2.cvtColor(q[...,:3],cv2.COLOR_BGR2HSV);m=((h[...,0]>82)&(h[...,0]<104)&(h[...,1]>24)&(h[...,1]<125)&(h[...,2]>165)&(q[...,3]>200)).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),np.uint8));c,l,s,_=cv2.connectedComponentsWithStats(m);o=np.zeros_like(m)
    for i in range(1,c):
        x,y,w,hh,a=s[i]
        if a>350 and a/(w*hh)>.55 and not(n=='b_workshop' and y>480 and hh<200):o[l==i]=1
    o=cv2.dilate(o,np.ones((3,3),np.uint8));cv2.imwrite(C+n+'.win.png',cv2.GaussianBlur(o*255,(0,0),.8))
json.dump(man,open('sizes.json','w'),indent=0);print(man)
