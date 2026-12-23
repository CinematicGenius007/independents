import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont as inst
for src,o,w in [(sys.argv[1],'fam700',700),(sys.argv[2],'corben',None),(sys.argv[3],'rethink700',700)]:
    f=TTFont(src); 
    if w: f=inst(f,{'wght':w})
    f.flavor=None; f.save(f'fonts/{o}.ttf'); print(o)
