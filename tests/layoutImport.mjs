import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

// Use independent XML so the importer cannot rely on its own export defaults.
export async function layoutImport(p,dir,load,save) {
  const zip = new JSZip();
  const root = "http://schemas.openxmlformats.org/";
  const rel = root+"officeDocument/2006/relationships";
  const ns = 'xmlns:p="'+root+'presentationml/2006/main" xmlns:a="'+root+
    'drawingml/2006/main" xmlns:r="'+rel+'"';
  function link(file,type,target) {
    zip.file(file.replace(/([^/]+)$/,"_rels/$1.rels"),
      '<Relationships xmlns="'+root+'package/2006/relationships">'+
      '<Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>');
  }
  zip.file("ppt/presentation.xml",'<p:presentation '+ns+'><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/></p:presentation>');
  link("ppt/presentation.xml","slide","slides/slide1.xml");
  link("ppt/slides/slide1.xml","slideLayout","../slideLayouts/slideLayout4.xml");
  link("ppt/slideLayouts/slideLayout4.xml","slideMaster","../slideMasters/slideMaster2.xml");
  link("ppt/slideMasters/slideMaster2.xml","theme","../theme/theme3.xml");
  const box=(x,y)=>'<a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="6096000" cy="914400"/></a:xfrm>';
  const shape=(i,type,transform,text="",style="")=>
    '<p:sp><p:nvSpPr><p:cNvPr id="'+(i+2)+'" name="Sample"/><p:cNvSpPr/><p:nvPr><p:ph idx="'+i+'" type="'+type+'"/></p:nvPr></p:nvSpPr>'+
    '<p:spPr>'+transform+'</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r>'+style+
    '<a:t>'+text+'</a:t></a:r></a:p></p:txBody></p:sp>';
  zip.file("ppt/slides/slide1.xml",'<p:sld '+ns+'><p:cSld><p:spTree>'+
    shape(0,"ctrTitle","","Inherited title")+
    shape(4,"obj","","Inherited body")+
    shape(5,"obj",box(635000,3810000),"Local override",'<a:rPr sz="1800" b="0"><a:solidFill><a:srgbClr val="9C2742"/></a:solidFill></a:rPr>')+
    '</p:spTree></p:cSld></p:sld>');
  zip.file("ppt/slideLayouts/slideLayout4.xml",'<p:sldLayout '+ns+'><p:cSld><p:spTree>'+
    shape(0,"ctrTitle",box(914400,457200))+
    shape(4,"body","")+shape(5,"body",box(12345,67890))+
    '</p:spTree></p:cSld></p:sldLayout>');
  zip.file("ppt/slideMasters/slideMaster2.xml",'<p:sldMaster '+ns+'><p:cSld>'+
    '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></p:bgPr></p:bg>'+
    '<p:spTree>'+shape(1,"body",box(1270000,2540000))+'</p:spTree></p:cSld>'+
    '<p:clrMap bg1="lt1"/><p:txStyles><p:titleStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="4000">'+
    '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:latin typeface="+mj-lt"/></a:defRPr></a:lvl1pPr></p:titleStyle>'+
    '<p:bodyStyle><a:lvl1pPr><a:defRPr sz="2400" b="1"/></a:lvl1pPr></p:bodyStyle></p:txStyles></p:sldMaster>');
  zip.file("ppt/theme/theme3.xml",'<a:theme '+ns+'><a:themeElements><a:clrScheme>'+
    '<a:lt1><a:srgbClr val="F4F6F9"/></a:lt1><a:accent1><a:srgbClr val="005576"/></a:accent1></a:clrScheme>'+
    '<a:fontScheme><a:majorFont><a:latin typeface="Georgia"/></a:majorFont></a:fontScheme></a:themeElements></a:theme>');
  const input=path.join(dir,"LayoutInput.pptx");
  fs.writeFileSync(input,await zip.generateAsync({type:"nodebuffer"}));
  await load(input);
  await p.locator(".slides .item").nth(2).waitFor();
  await p.getByLabel("Project name",{exact:true}).fill("ResolvedLayout");
  const out=await save("ResolvedLayout","pptx");
  const xml=await out.file("ppt/slides/slide1.xml").async("string");
  const shapes=xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g);
  assert.equal(shapes.length,3);
  assert.match(xml, /<p:bg>[\s\S]*?F4F6F9/i);
  for (const [i,x,y,size] of [[0,914400,457200,4000],[1,1270000,2540000,2400],[2,635000,3810000,1800]]) {
    assert.ok(shapes[i].includes('x="'+x+'" y="'+y+'"'));
    assert.ok(shapes[i].includes('sz="'+size+'"'));
  }
  assert.match(shapes[0],/typeface="Georgia"/);
  assert.match(shapes[0],/algn="ctr"/);
  assert.match(shapes[0],/005576/);
  assert.match(shapes[1],/ b="1"/);
  assert.doesNotMatch(shapes[2],/ b="1"/);
  assert.match(shapes[2],/9C2742/i);
  console.log("PPTX layout and master geometry, theme, font and local overrides passed");
}
