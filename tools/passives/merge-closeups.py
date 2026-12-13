# Second pass: adds what the close-up photos showed (docs/passives/closeup-*.json) to docs/passives/placed.json -> placed-final.json
# Rules: value read and agrees + SAMS line within 6 units -> a placed probable part becomes confirmed; an unplaced/unsure part becomes probable.
# Value read and disagrees -> the part keeps its place but becomes unsure, with the reading shown. Two parts on one body: a part whose value
# agrees keeps it; otherwise both are unsure.
import json,math,collections
P={o['ref']:o for o in json.load(open('docs/passives/placed.json'))}
rank={'yes':4,'partial':3,'no':2,'unreadable':1}
best={}
for e in json.load(open('docs/passives/closeup-left.json'))+json.load(open('docs/passives/closeup-right.json')):
    if not e.get('photo'): continue
    k=(rank.get(e['match'],0),1 if e.get('body') else 0)
    if e['ref'] not in best or k>best[e['ref']][0]: best[e['ref']]=(k,e)
near=lambda a,b:a and b and math.dist(a,b)<=4
for ref,(k,e) in best.items():
    o=P.get(ref)
    if not o: continue
    o['photoRead']=e.get('read'); o['photoMatch']=e['match']; o['photo']=e['photo']
    if e['match']=='yes' and e.get('body') and (e.get('lineDist') or 99)<=6:
        if o['body'] and near(o['body'],e['body']) and o['conf'] in ('probable','confirmed'):
            o['conf']='confirmed'; o['why']=[]
        else:
            o['body']=e['body']; o['ends']=e.get('ends'); o['upright']=e.get('upright',False)
            o['conf']='probable'; o['why']=[]; o['byValue']=True
    elif e['match']=='no' and o['body'] and e.get('body') and near(o['body'],e['body']):
        o['conf']='unsure'; o['why']=['colour bands or print read on your photo: %s; the wiring list says %s'%(e.get('read'),o.get('value'))]
# one body, one part
owners=collections.defaultdict(list)
for o in P.values():
    if o['body']: owners[tuple(round(v) for v in o['body'])].append(o)
for k,lst in owners.items():
    if len(lst)<2: continue
    good=[o for o in lst if o.get('photoMatch')=='yes']
    for o in lst:
        if len(good)==1 and o is not good[0]:
            o['body']=None;o['ends']=None;o['conf']='unsure';o['why']=['its first place turned out to be %s'%good[0]['ref']]
        elif len(good)!=1:
            o['conf']='unsure'; o['why']=list(o.get('why') or [])+['shares a spot with '+','.join(x['ref'] for x in lst if x is not o)]
json.dump(list(P.values()),open('docs/passives/placed-final.json','w'),indent=0)
c=collections.Counter((o['conf'],bool(o['body'])) for o in P.values());print(c)
# A part placed by its value alone is only probable if no other part with the same value sits within 10 units (else which is which is open)
P=json.load(open('docs/passives/placed-final.json'))
inv=json.load(open('docs/passives/inventory-left.json'))+json.load(open('docs/passives/inventory-right.json'))
n=0
for o in P:
    if o.get('byValue') and o['conf']=='probable':
        twins=[x['ref'] for x in P if x is not o and x['body'] and x.get('value')==o.get('value') and math.dist(x['body'],o['body'])<=10]
        if twins: o['conf']='unsure'; o['why']=['sits next to '+', '.join(twins)+' with the same value, so which is which is not settled']; n+=1
json.dump(P,open('docs/passives/placed-final.json','w'),indent=0)
print('twin-demoted',n)
