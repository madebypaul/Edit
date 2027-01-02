import sys,onnx,numpy as np
from onnx import numpy_helper as nh,helper as h
f,out=sys.argv[1:3];m=onnx.load(f);g=m.graph
print('opset',[(o.domain,o.version) for o in m.opset_import]);use={}
for n in g.node:
    for i,x in enumerate(n.input): use.setdefault(x,[]).append((n.op_type,i,n))
new=[];inits=[];a=b=0
consts=[n for n in g.node if n.op_type=='Constant' and n.attribute[0].name=='value' and np.prod(n.attribute[0].t.dims or [1])>2000]
print('big consts',len(consts))
for n in consts:
    t=n.attribute[0].t;t.name=n.output[0];g.initializer.append(t);g.node.remove(n)
for t in list(g.initializer):
    w=nh.to_array(t);b+=w.nbytes
    if w.dtype not in(np.float32,) or w.size<2000: inits.append(t);a+=w.nbytes;continue
    u=use.get(t.name,[]);ops={(o,i) for o,i,_ in u}
    if ops<={('Conv',1)} and w.ndim==4: ax=0
    elif ops<={('MatMul',1)} and w.ndim==2: ax=1
    elif w.ndim>=2: ax=0
    else: inits.append(t);a+=w.nbytes;continue
    r=tuple(i for i in range(w.ndim) if i!=ax);s=np.maximum(np.abs(w).max(axis=r)/127,1e-12).astype('f4');sh=[1]*w.ndim;sh[ax]=-1
    q=np.clip(np.round(w/s.reshape(sh)),-127,127).astype('i1');a+=q.nbytes
    inits+=[nh.from_array(q,t.name+'_q'),nh.from_array(s,t.name+'_s')];new.append(h.make_node('DequantizeLinear',[t.name+'_q',t.name+'_s'],[t.name],axis=ax))
nodes=list(g.node);del g.node[:];g.node.extend(new+nodes);del g.initializer[:];g.initializer.extend(inits)
for o in m.opset_import:
    if o.domain in('','ai.onnx') and o.version<13: o.version=13;print('opset raised')
onnx.save(m,out);print(b/1e6,'->',a/1e6,len(new))
