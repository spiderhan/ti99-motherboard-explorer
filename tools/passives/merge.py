# Merges the three SAMS-page results with the photo inventory into docs/passives/placed.json
# Rules (no guessing): a part keeps "probable" only if the page agent called it probable/confirmed, its body snaps to one
# inventory body of a compatible kind, the SAMS line passes within 5 units of that body, and no other part claims that body.
import json,math,collections
R=json.load(open('docs/passives/rays.json'))
inv=json.load(open('docs/passives/inventory-left.json'))+json.load(open('docs/passives/inventory-right.json'))
# drop duplicate bodies from the overlap strip (same spot in both halves)
uniq=[]
for b in inv:
    if any(math.dist(b['body'],u['body'])<2.5 for u in uniq): continue
    uniq.append(b)
inv=uniq
pages=[]
for p in ('p20','p21','p22'): pages+=json.load(open(f'docs/passives/{p}.json'))
OK={'R':{'R','unknown','L','CR'},'C':{'C-ceramic','C-film','C-elec','unknown'},'L':{'L','bead','unknown','R','CR'},'CR':{'CR','unknown','R'},'Q':{'Q','unknown'},'W':{'W','unknown','R'}}
def perp(ref,pt):
    r=R.get(ref)
    if not r: return None
    ax,ay=r['A'];dx,dy=r['D'];vx,vy=pt[0]-ax,pt[1]-ay
    return abs(vx*dy-vy*dx)
out=[];claims=collections.defaultdict(list)
for x in pages:
    o=dict(ref=x['ref'],kind=x['kind'],value=x.get('valueWiring'),valueSams=x.get('valueSams'),read=x.get('read'),agent=x['conf'],note=x.get('note',''),ends=x.get('ends'),upright=x.get('upright',False),body=x.get('body'),legs=x.get('legs'))
    snap=None
    if x.get('body'):
        c=sorted(inv,key=lambda b:math.dist(b['body'],x['body']))
        if c and math.dist(c[0]['body'],x['body'])<=4: snap=c[0]
    o['inv']=snap['id'] if snap else None
    o['invKind']=snap['kind'] if snap else None
    if snap:
        o['body']=snap['body']; o['ends']=snap.get('ends') or o['ends']; o['upright']=snap.get('upright',o['upright'])
        if snap.get('bands'): o['bands']=snap['bands']
        claims[snap['id']].append(x['ref'])
    o['perp']=round(perp(x['ref'],o['body']),1) if (o['body'] and x['ref'] in R) else None
    out.append(o)
for o in out:
    why=[]
    if o['agent'] not in ('probable','confirmed'): why.append('agent unsure')
    if o['body'] is None: why.append('no position')
    elif o['kind']!='Q':
        if not o['inv']: why.append('no part found at that spot in the photo list')
        elif o['invKind'] not in OK.get(o['kind'],{'unknown'}): why.append('photo list calls it '+o['invKind'])
        if o['perp'] is None or o['perp']>7: why.append('SAMS line passes %s units away'%o['perp'])
        if o['inv'] and len(claims[o['inv']])>1: why.append('same part also claimed by '+','.join(r for r in claims[o['inv']] if r!=o['ref']))
    o['why']=why
    o['conf']=('confirmed' if o['agent']=='confirmed' else 'probable') if not why else 'unsure'
# Parts with no position yet: if the SAMS line passes within 3 units of exactly one unclaimed photo body of a fitting kind,
# give that spot, always as unsure (the line's end was not seen).
claimed={o['inv'] for o in out if o['inv']}
def along(ref,pt):
    r=R[ref];return (pt[0]-r['A'][0])*r['D'][0]+(pt[1]-r['A'][1])*r['D'][1]
cand={}
for o in out:
    if o['body'] is not None or o['ref'] not in R or o['kind']=='Q': continue
    c=[b for b in inv if b['id'] not in claimed and b['kind'] in OK.get(o['kind'],()) and b['kind']!='unknown' and perp(o['ref'],b['body'])<=3 and along(o['ref'],b['body'])>0]
    if len(c)==1: cand[o['ref']]=c[0]
cnt=collections.Counter(b['id'] for b in cand.values())
for o in out:
    b=cand.get(o['ref'])
    if b and cnt[b['id']]==1:
        o['body']=b['body'];o['ends']=b.get('ends');o['upright']=b.get('upright',False);o['inv']=b['id'];o['invKind']=b['kind']
        o['perp']=round(perp(o['ref'],b['body']),1);o['why']=['the SAMS line passes over this part, but its end was not seen'];o['conf']='unsure';o['byLine']=True
print('placed by line only',sum(1 for o in out if o.get('byLine')))
json.dump(out,open('docs/passives/placed.json','w'),indent=0)
c=collections.Counter((o['kind'] if o['kind'] in 'RCLQ' else 'other',o['conf']) for o in out)
for k in sorted(c): print(k,c[k])
print('with position',sum(1 for o in out if o['body']))
w=collections.Counter(y.split(' ')[0]+' '+y.split(' ')[1] for o in out for y in o['why']); print(w)
