import sys,json,gzip,importlib.util,openpyxl
spec=importlib.util.spec_from_file_location('extract','manual-v1/tools/extract.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
w=openpyxl.load_workbook(sys.argv[1],data_only=False)
# Reuse the existing formula map; read only constants from the copy.
sheets={s.title:{c.coordinate:c.value for row in s for c in row if c.value is not None and c.data_type!='f'} for s in w}
source=json.load(gzip.open('wind-reader/v5/workbook-source-map.json.gz','rt'))[0]
for sheet in source['sheets']:
 for cell in sheet['formulas']:sheets[sheet['name']][cell['cell']]=cell['formula']
for s in ['1w toma s7','2w toma s7','3w toma s7']:
 try:
  cells=m.compile_cells(sheets,roots=[(s,c) for c in ['B22','B23','B24','B25','B27','B28','B29','B30']]);json.dump({'source':'320-8','sheet':s,'cells':cells},open('wind-reader/v5/'+s.replace(' ','-')+'.json','w'),separators=(',',':'));print(s,len(cells))
 except Exception as e: print(s,type(e).__name__,str(e)[:140])
