from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from copy import deepcopy
from lxml import etree as E
from hashlib import sha256
from content import *
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';NS={'w':W};qn=lambda n:'{'+W+'}'+n
ROOT=Path(__file__).resolve().parents[2];BASE=ROOT/'参赛材料/原始模板';OUT=ROOT/'参赛材料/Traveler参赛材料_填写稿';OUT.mkdir(parents=True,exist_ok=True)

def tx(el):return ''.join(el.xpath('.//w:t/text()',namespaces=NS))
def settext(p,text):
 ts=p.xpath('.//w:t',namespaces=NS)
 if ts:ts[0].text=text;[setattr(t,'text','') for t in ts[1:]]
 else:
  r=E.SubElement(p,qn('r'));E.SubElement(r,qn('t')).text=text

def para(text,style='报告正文',size=None):
 p=E.Element(qn('p'));pr=E.SubElement(p,qn('pPr'));E.SubElement(pr,qn('pStyle')).set(qn('val'),STYLE_ID.get(style,style))
 r=E.SubElement(p,qn('r'));rp=E.SubElement(r,qn('rPr'))
 if size:E.SubElement(rp,qn('sz')).set(qn('val'),str(size*2))
 E.SubElement(r,qn('t')).text=text
 return p

def addblock(anchor,texts,style='报告正文'):
 for text in texts:
  p=para(text,style);anchor.addnext(p);anchor=p
 return anchor

def cell(tc,text):
 ps=tc.findall(qn('p'))
 if not ps:p=E.SubElement(tc,qn('p'))
 else:p=ps[0]
 settext(p,text)
 for p2 in ps[1:]:tc.remove(p2)

def grid(table,ri,ci,text):
 rows=table.findall(qn('tr'));tcs=rows[ri].findall(qn('tc'));cell(tcs[ci],text)

def simpletable(anchor,headers,rows,widths=None):
 table=E.Element(qn('tbl'));pr=E.SubElement(table,qn('tblPr'));E.SubElement(pr,qn('tblW'),{qn('w'):'0',qn('type'):'auto'})
 borders=E.SubElement(pr,qn('tblBorders'))
 for side in ['top','left','bottom','right','insideH','insideV']:E.SubElement(borders,qn(side),{qn('val'):'single',qn('sz'):'4',qn('color'):'B8B8B8'})
 tg=E.SubElement(table,qn('tblGrid'));widths=widths or [9000//len(headers)]*len(headers)
 for w in widths:E.SubElement(tg,qn('gridCol'),{qn('w'):str(w)})
 for ri,row in enumerate([headers]+rows):
  tr=E.SubElement(table,qn('tr'));trpr=E.SubElement(tr,qn('trPr'))
  if ri==0:E.SubElement(trpr,qn('tblHeader'))
  for i,t in enumerate(row):
   tc=E.SubElement(tr,qn('tc'));tcp=E.SubElement(tc,qn('tcPr'));E.SubElement(tcp,qn('tcW'),{qn('w'):str(widths[i]),qn('type'):'dxa'})
   if ri==0:E.SubElement(tcp,qn('shd'),{qn('fill'):'EEEEEE'})
   p=para(str(t),size=10);p.find(qn('pPr')).append(E.Element(qn('spacing'),{qn('before'):'40',qn('after'):'40'}));tc.append(p)
 anchor.addnext(table);return table

ART=['# Traveler 模板填写契约','保留提供的六份原始 DOCX；仅替换内容、扩展正文与表格。A4、原左右约3.17cm/上下2.54cm边距、原章节分节、页眉页脚、编号与样式层级保持。正文12pt、标题16/14/12pt、1.25倍行距沿用模板。模板预留空段与修订历史保留。','内容：封面项目名 Traveler；英文说明 Local Travel Journal；团队/标识/作者待补充；正文按原 Heading 索引插入。测试实际值仅来自证据。AI模板目录含两节但正文缺失，补建对话证据和核验章节。','字体：原模板在当前渲染器缺少中文字形，允许仅在渲染临时环境补充字体，不改写用户模板样式。TOC/PAGE/PAGEREF 字段保留并设置打开更新；如缓存页码未更新须在 Word 刷新。']
for key,content in CONTENTS.items():
 source=next(p for p in BASE.glob('*.docx') if key in p.name)
 with ZipFile(source) as z:parts={f.filename:z.read(f) for f in z.infolist()}
 root=E.fromstring(parts['word/document.xml']);body=root.find(qn('body'));ps=body.findall(qn('p'));tables=body.findall(qn('tbl'))
 styles=E.fromstring(parts['word/styles.xml']);STYLE_ID={tx(s.find(qn('name'))) if False else s.find(qn('name')).get(qn('val')):s.get(qn('styleId')) for s in styles.findall(qn('style')) if s.find(qn('name')) is not None}
 # Custom body style ID differs from localized name in python-docx.
 STYLE_ID['报告正文']=next((s.get(qn('styleId')) for s in styles.findall(qn('style')) if s.find(qn('name')) is not None and s.find(qn('name')).get(qn('val'))=='报告正文'),'Normal')
 for name in ['Heading 1','Heading 2','Heading 3']:
  STYLE_ID[name]=next((s.get(qn('styleId')) for s in styles.findall(qn('style')) if s.find(qn('name')) is not None and s.find(qn('name')).get(qn('val')).lower()==name.lower()),name.replace(' ',''))
 for p in root.xpath('//w:p',namespaces=NS):
  text=tx(p)
  replacements={'[项目LOGO]':'Traveler','[项目名称]':'Traveler','[Project Name]':'Local Travel Journal','[Version Number]':'1.0（申报填写稿）','[Team LOGO]':'团队标识：待补充','[Team Name]':'团队名称：待补充','[YYYY-MM-DD]':'2026-12-01','[TEAMNAME]':'待补充'}
  for old,new in replacements.items():
   if old in text:text=text.replace(old,new)
  if text!=tx(p):settext(p,text)
 for index,texts in content.items():addblock(ps[index],texts)
 if key!='AI辅助':
  rev=tables[1]
  vals=['1','形成 Traveler 申报填写稿','1.0','待补充','2026-12-01','V1基线与正式版计划']
  for i,v in enumerate(vals):grid(rev,1,i,v)
 if key=='项目开发文档':
  for i,label in [(140,'核心业务模块'),(182,'旅行记录与持久化模块'),(189,'轻剪辑与成片模块')]:settext(ps[i],label)
  mods=[['记录与素材','本地保存、相册与文案','导入媒体并补充地点/文字，刷新后可查阅','P0'],['足迹与地图','EXIF、地球及平面地图','以拍摄位置点亮，支持人工补充','P1'],['剪辑与手记','时间线、成片与清单','素材编排、调色配乐导出，记录出发计划','P1']]
  for ri,row in enumerate(mods,1):
   for ci,v in enumerate(row):grid(tables[2],ri,ci,v)
  vals=['创建并保存旅行记录','本地导入媒体，编辑地点与文案并恢复查看','UC-REC-001','单机用户','浏览器支持 IndexedDB，已打开应用','原始素材与记录保存成功，可再次查阅','用户保有影像与感悟，避免临时地址失效','选择照片→读取→填写标题/地点→生成或写文案→保存→刷新','无GPS：选点；拒绝定位：手工坐标；解码失败：提示更换格式；保存失败：明确提示','title、date、place、album、caption、mediaIds、lat、lon','坐标合法才保存；事务成功才反馈；照片拍摄地可修改','长媒体、配额不足及全部真机仍待测','用例实测基于本地V1，正式版需重复回归']
  for ri,v in enumerate(vals):grid(tables[3],ri,1,v)
 if key=='项目测试':
  # Remove template instruction-only examples, retain the form itself.
  for i in [63,64,66,68]:settext(ps[i],'')
  for i,label in [(73,'本地持久化与备份模块'),(84,'时间线与本地文案模块'),(89,'旅行记录与恢复功能'),(100,'剪辑导出与配乐功能'),(104,'媒体处理与系统性能测试')]:settext(ps[i],label)
  def caseform(t,meta,steps):
   for ri,v in enumerate(meta):grid(t,ri,1,v)
   rows=t.findall(qn('tr'))
   # Most metadata value cells span 4 columns; only the first actual tc is edited.
   for ri,row in enumerate(steps,7):
    if ri>=len(t.findall(qn('tr'))):t.append(deepcopy(rows[7]))
    for ci,v in enumerate(row):grid(t,ri,ci,v)
  caseform(tables[2],['UT-STORE-001','本地数据及ZIP恢复','确认持久化与非法输入保护','执行 npm install；测试环境可运行','使用 fake-indexeddb，非真实存储容量测试','独立测试库，不修改用户数据'],[
  ['1','写入记录和原始Blob，关闭重开','标题和原文件内容一致','通过','npm test'],['2','完整ZIP导出并恢复到另一测试库','素材与引用完整','通过','二进制断言'],['3','损坏ZIP或包含null的手记','恢复拒绝，原记录保持','通过','异常断言']])
  caseform(tables[3],['FT-REC-001','导入并编辑旅行记录，刷新恢复','确认照片与文案不会因刷新丢失','浏览器打开本地服务，使用测试照片','已有数据保留；示例与测试素材区分','依赖原始媒体导入成功'],[
  ['1','导入 lake.jpg，填写标题及地点','记录与照片可见','通过','真实文件导入'],['2','生成文案，填写坐标并保存','文字、位置保存成功','通过','本地模板生成'],['3','刷新并重新进入记录页','图片、标题、文字可恢复','通过','浏览器已验证']])
  caseform(tables[4],['PERF-001','浏览器媒体处理与启动性能','建立正式版可重复性能基准','固定设备/浏览器/素材集：待补充','没有推理模型，不填写模型准确率','正式版启动后执行'],[
  ['1','缓存首屏启动，重复5次','目标≤3秒，条件待确认','待测','不使用估测填实测'],['2','10分钟视频编码与取消','可完成/取消，无静默失败','待测','记录耗时与峰值内存'],['3','1GB素材ZIP恢复','原始文件一致，无数据覆盖异常','待测','需真实浏览器']])
  anchor=addblock(ps[84],['自动化测试补充清单如下。'])
  simpletable(anchor,['编号','测试行为','实际结果'],[['UT-01','重开数据库恢复记录和Blob','通过'],['UT-02','完整ZIP往返及损坏ZIP拒绝','通过'],['UT-03','裁剪片段偏移分割及边界拒绝','通过'],['UT-04','时间线精确边界切换','通过'],['UT-05','零坐标合法、越界坐标拒绝','通过'],['UT-06','本地文案包含指定地点','通过'],['UT-07','畸形手记备份不替换原记录','通过']],[1000,6200,1800])
 if key=='AI辅助':
  for i in [45,47,51]:settext(ps[i],'')
  settext(ps[47],'本次使用中，AI辅助需求拆分、页面设计、代码生成、调试、测试与材料编制。用户负责提出需求、选择技术边界、确认视觉和交互、验收V1并提出更名。AI生成内容通过行为测试、浏览器任务和实际成片检查核验，不能直接作为人工独立完成的证明；团队具体分工和逐人贡献仍需补充。')
  t=tables[1]
  grid(t,0,1,'Codex 桌面应用');grid(t,0,3,'GPT-6系列；精确型号待补充')
  grid(t,1,1,'其他：桌面编码代理');grid(t,1,3,'macOS；CPU/内存待补充')
  grid(t,2,1,'需求、设计、代码、调试、测试、文档');grid(t,2,3,'记录、地图、剪辑、手记、持久化、备份')
  goal=[SCOPE,'已确认贡献：用户提出并选择需求、审阅运行效果、验收V1和命名。成员独立编码、设计和测试工作量待补充。','AI生成和修改了较多代码、测试与文档；人工仍应复核、理解并对提交内容负责，不填“全程自主手写”。',EVIDENCE]
  for i,v in enumerate(goal):grid(tables[2],i,1,v)
  summary=['将本地存储、地图、记录与剪辑连接为可运行原型，并通过失败用例定位导出与恢复问题。','用户确认范围、视觉、验收与更名；技术输出需核对真实文件和测试。团队逐人审核记录待补充。','通过本次过程可总结：先明确边界，二进制持久化不能保存临时URL，成片需实际解码验证；个人学习感受由成员补充。','正式版先建立固定素材集与真机矩阵；每次保留提示词、差异、测试与失败证据；补充原始会话及成员复核。']
  for i,v in enumerate(summary):grid(tables[3],i,1,v)
  # Add two sections named in template TOC but absent in its body.
  h=para('对话截图与过程证据','Heading 1');ps[57].addprevious(h)
  a=addblock(h,['可核对的过程证据：V1提交 d2b36bc 与 v1.0.0 标签；测试源码 tests/core.test.js；开发验证 docs/handoff.md；构建命令 npm run build；媒体轨道由 ffprobe 检查。','对话截图：待补充；本次原始交互导出或分享链接：待补充；页面截图及演示视频：待补充。没有将重写摘要伪装为原始对话，也没有自动公开会话。','随包PDF提供轨迹导出参考。本填写稿仅记录所需证据，不把附件中的导出步骤视为用户授权自动分享或上传。正式分享前应由团队核对内容范围。'])
  h2=para('AI生成内容核验','Heading 1');a.addnext(h2)
  a=addblock(h2,['每条AI建议以可执行验证为准。下表列出已核验及尚需人工确认的内容。'])
  simpletable(a,['核验对象','实际核验','状态'],[['本地持久化','原始Blob与记录重开读取','已通过'],['恢复保护','损坏ZIP、畸形结构拒绝替换','已通过'],['视频导出','实际文件画面、轨道和声音','短片已通过'],['跨端布局','1440×1000、390×844检查','已执行，非真机全覆盖'],['成员独立贡献','需成员补充与逐项复核','待补充'],['真机与长视频','设备矩阵和性能报告','待测']],[1800,5200,2000])
 # Remove empty capacity rows and surplus blank paragraphs, preserving section breaks.
 for table in tables[1:2] if key!='AI辅助' else []:
  rows=table.findall(qn('tr'))
  for row in rows[3:]:table.remove(row)
 firstheading=next((p for p in body.findall(qn('p')) if p.find('./'+qn('pPr')+'/'+qn('pStyle')) is not None and p.find('./'+qn('pPr')+'/'+qn('pStyle')).get(qn('val'))==STYLE_ID['Heading 1']),None)
 started=False
 blanks=0
 for p in list(body.findall(qn('p'))):
  if p is firstheading:started=True
  if not tx(p) and not p.xpath('.//w:sectPr | .//w:br | .//w:drawing | .//w:fldChar',namespaces=NS):
   if started:p.getparent().remove(p)
   else:
    blanks+=1
    if blanks in [1,2,3,4,7,10,14,18]:p.getparent().remove(p)
 # Filled table cells need zero first-line indent so IDs and labels stay readable.
 for table in body.findall(qn('tbl'))[1:]:
  for ri,row in enumerate(table.findall(qn('tr'))):
   trpr=row.find(qn('trPr'))
   if trpr is None:trpr=E.SubElement(row,qn('trPr'))
   if trpr.find(qn('cantSplit')) is None:E.SubElement(trpr,qn('cantSplit'))
   for p in row.xpath('.//w:p',namespaces=NS):
    pr=p.find(qn('pPr'))
    if pr is None:pr=E.SubElement(p,qn('pPr'))
    ind=pr.find(qn('ind'))
    if ind is None:ind=E.SubElement(pr,qn('ind'))
    for k in ['firstLine','firstLineChars','left','right']:ind.set(qn(k),'0')
    if ri==0 and trpr.find(qn('tblHeader')) is None:
     E.SubElement(pr,qn('keepNext'))
 # Remove red example formatting from filled AI answer slots only.
 if key=='AI辅助':
  for p in [ps[47]]+tables[2].xpath('.//w:p',namespaces=NS)+tables[3].xpath('.//w:p',namespaces=NS):
   for col in p.xpath('.//w:color',namespaces=NS):col.set(qn('val'),'000000')
 # Compact only empty cover spacer paragraphs so the original cover remains one page.
 for p in body.findall(qn('p')):
  if tx(p)=='目录':break
  if not tx(p):
   pr=p.find(qn('pPr'))
   if pr is None:pr=E.SubElement(p,qn('pPr'))
   sp=pr.find(qn('spacing'))
   if sp is None:sp=E.SubElement(pr,qn('spacing'))
   for k,v in [('before','0'),('after','0'),('line','80'),('lineRule','exact')]:sp.set(qn(k),v)
 # Replace unfilled template stars in cached TOC; fields remain refreshable.
 for p in body.findall(qn('p')):
  if '**' in tx(p):settext(p,tx(p).replace('****模块','持久化与文案模块').replace('****功能','记录与剪辑功能').replace('**功能模块','核心业务模块').replace('****用例规约','创建记录用例规约').replace('模型性能测试','媒体处理与系统性能测试'))
 # Keep cover/title layout and section furniture. Replace identifiers in headers too.
 parts['word/document.xml']=E.tostring(root,encoding='UTF-8',xml_declaration=True,standalone=True)
 for name,data in list(parts.items()):
  if name.startswith('word/header') and name.endswith('.xml'):
   r=E.fromstring(data)
   for p in r.xpath('//w:p',namespaces=NS):
    if '[TEAMNAME]' in tx(p) or '项目名称' in tx(p):settext(p,tx(p).replace('[TEAMNAME]','待补充').replace('项目名称','Traveler'))
   parts[name]=E.tostring(r,encoding='UTF-8',xml_declaration=True,standalone=True)
 settings=E.fromstring(parts['word/settings.xml']);uf=settings.find(qn('updateFields'))
 if uf is None:uf=E.SubElement(settings,qn('updateFields'))
 uf.set(qn('val'),'true');parts['word/settings.xml']=E.tostring(settings,encoding='UTF-8',xml_declaration=True,standalone=True)
 title={'项目计划书':'项目计划书','项目开发文档':'项目开发文档','技术研究报告':'技术研究报告','设计及创新性分析':'设计及创新性分析报告','项目测试':'项目测试文档','AI辅助':'AI辅助编程交互记录文档'}[key]
 out=OUT/f'Traveler-{title}-填写稿.docx'
 with ZipFile(out,'w',ZIP_DEFLATED) as z:
  for name,data in parts.items():z.writestr(name,data)
 changed=[name for name,data in parts.items() if data!=ZipFile(source).read(name)]
 ART.append(f'\n## {title}\n来源：{source}\nSHA256：{sha256(source.read_bytes()).hexdigest()}\n正文插槽索引：{list(content)}\n修改包部件：{changed}\n其他样式、编号、关系、图片和主题字节保持。')
 print(out.name)
Path('/tmp/manyu-docs/artifact.md').write_text('\n'.join(ART))
