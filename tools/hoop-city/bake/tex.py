from PIL import Image,ImageFilter,ImageDraw,ImageOps,ImageEnhance
import numpy as np,os
A='/tmp/claude-0/s/824741791463/scratchpad/mh/x-ara3d-data-1.4.0/package/assets/textures/'
os.makedirs('out/tex',exist_ok=True)
def skin(src,out,size,q):
    im=Image.open(A+src).convert('RGB').resize((2048,2048)); a=np.asarray(im).astype(float)
    # sanitise: repaint pelvis, chest details and unused UV islands with local mean skin tone
    base=a[560:640,700:760].reshape(-1,3).mean(0)
    def blot(cx,cy,rx,ry):
        yy,xx=np.mgrid[0:2048,0:2048]; d=np.sqrt(((xx-cx)/rx)**2+((yy-cy)/ry)**2); m=np.clip((1.25-d)/.35,0,1)[:,:,None]
        a[:]=a*(1-m)+base*m
    for c in [(780,1085,190,150),(560,1100,120,120),(1000,1100,120,120),(770,1450,230,230),(610,600,70,60),(950,600,70,60)]: blot(*c)
    im=Image.fromarray(a.clip(0,255).astype('uint8')).resize((size,size),Image.LANCZOS); im.save('out/tex/'+out+'.webp',quality=q,method=6)
skin('skin_young_african_male.jpg','sk_ma',2048,62); skin('skin_young_african_male_bare.jpg','sk_mb',1024,60)
skin('skin_young_caucasian_male.jpg','sk_mc',2048,62); skin('skin_young_asian_male.jpg','sk_ms',1024,66)
skin('skin_young_african_female.jpg','sk_fa',1024,66); skin('skin_young_caucasian_female.jpg','sk_fc',1024,66); skin('skin_young_asian_female.jpg','sk_fs',1024,66)
# sneakers: neutral white/grey so the team colour can tint the accents (alpha = accent mask)
im=Image.open(A+'outfit_shoes05.jpg').convert('RGB').resize((512,512),Image.LANCZOS); a=np.asarray(im).astype(float); mx=a.max(2);mn=a.min(2); sat=(mx-mn)/np.maximum(mx,1); acc=np.clip((sat-.35)*4,0,1)*np.clip(mx/90,0,1)
g=a.mean(2); g=np.clip(g*1.12+8,0,255); o=np.stack([g,g,g,acc*255],2).astype('uint8'); Image.fromarray(o,'RGBA').save('out/tex/shoe.webp',quality=80,method=6,exact=True)
for f,o,s,q in [('outfit_male_elegantsuit01.jpg','suit',1024,70),('outfit_male_casualsuit04_dye.jpg','mcas',1024,66),('outfit_female_casualsuit01_dye.jpg','fcas',1024,66),('outfit_female_sportsuit01_dye.jpg','fspo',512,70)]:
    p=A+f
    if not os.path.exists(p): print('no',f,[x for x in os.listdir(A) if x.startswith(f[:22])]); p=p.replace('_dye','')
    im=Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS); dr=ImageDraw.Draw(im); k=s/256
    boxes={'mcas':[(120,18,166,62)],'fcas':[(182,20,228,64)]}.get(o,[])
    for (x0,y0,x1,y1) in boxes:
        x0,y0,x1,y1=[int(v*k) for v in(x0,y0,x1,y1)]; pt=im.crop((x0,y1-2,x1,y1-1)).resize((x1-x0,y1-y0)).filter(ImageFilter.GaussianBlur(3)); m=Image.new('L',pt.size,0); ImageDraw.Draw(m).rounded_rectangle((3,3,pt.size[0]-4,pt.size[1]-4),14,fill=255); im.paste(pt,(x0,y0),m.filter(ImageFilter.GaussianBlur(3)))
    im.save('out/tex/'+o+'.webp',quality=q,method=6)
for h,s in [('afro01',512),('short02',512),('short04',512),('ponytail01',512),('toigo_blunt_bob',512)]:
    p=A+f'hair_{h}_dye.png'; Image.open(p).convert('RGBA').resize((s,s),Image.LANCZOS).save(f'out/tex/h_{h}.webp',quality=48,method=6)
b=Image.open(A+'eyebrows_eyebrow001.png').convert('RGBA'); print('brow',b.size); b.resize((256,128) if b.width>b.height else (256,256)).save('out/tex/brow.webp',quality=70)
b=Image.open(A+'eyebrows_eyebrow004.png').convert('RGBA'); b.resize((256,256)).save('out/tex/browf.webp',quality=70)
e=Image.open(A+'eyes_darkbrown.png').convert('RGBA');print('eye',e.size); e.convert('RGB').resize((256,256)).save('out/tex/eye.webp',quality=80)
t=0
for f in sorted(os.listdir('out/tex')): z=os.path.getsize('out/tex/'+f); t+=z; print(f,z,end='; ')
print('\ntotal',t)
L=sorted(os.listdir('out/tex')); s=Image.new('RGB',(6*260,4*260),(90,90,120))
for i,f in enumerate(L):
    im=Image.open('out/tex/'+f).convert('RGBA').resize((256,256)); s.paste(im,((i%6)*260,(i//6)*260),im)
s.save('sheet2.png')
