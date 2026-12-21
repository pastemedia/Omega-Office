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
  const append=async(file,end,value)=>{
    const xml=await zip.file(file).async("string");
    zip.file(file,xml.replace(end,value+end));
  };
  await append("ppt/presentation.xml","</p:sldIdLst>",'<p:sldId id="257" r:id="rId2"/>');
  await append("ppt/_rels/presentation.xml.rels","</Relationships>",'<Relationship Id="rId2" Type="'+rel+'/slide" Target="slides/slide2.xml"/>');
  zip.file("ppt/slides/slide2.xml",(await zip.file("ppt/slides/slide1.xml").async("string")).replace("<p:sld ",'<p:sld showMasterSp="0" '));
  link("ppt/slides/slide2.xml","slideLayout","../slideLayouts/slideLayout4.xml");
  await append("ppt/slideMasters/_rels/slideMaster2.xml.rels","</Relationships>",'<Relationship Id="rIdLogo" Type="'+rel+'/image" Target="../media/logo.png"/>');
  zip.file("ppt/media/logo.png",Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64"));
  await append("ppt/slideMasters/slideMaster2.xml","</p:spTree>",
    '<p:sp><p:nvSpPr><p:cNvPr id="11" name="Bar"/></p:nvSpPr><p:spPr>'+box(0,5600000).replace("<a:xfrm>",'<a:xfrm rot="5400000">')+'<a:prstGeom prst="rect"/><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:spPr></p:sp>'+
    '<p:pic><p:nvPicPr><p:cNvPr id="2" name="Logo" descr="Studio mark"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdLogo"/></p:blipFill><p:spPr>'+box(100000,200000).replace("<a:xfrm>",'<a:xfrm rot="2700000" flipV="1">')+'</p:spPr></p:pic>');
  const caption=(id,text)=>shape(id,"body",box(100000,5600000),text).replace(/<p:ph [^>]+\/>/,"");
  // Map a child coordinate system to a translated and scaled parent box.
  const group=(id,content,x=1000000,y=500000,width=4000000,hidden=0)=>
    '<p:grpSp><p:nvGrpSpPr><p:cNvPr id="'+id+'" name="Group" hidden="'+hidden+'"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'+
    '<p:grpSpPr><a:xfrm><a:off x="'+x+'" y="'+y+'"/><a:ext cx="'+width+'" cy="3000000"/>'+
    '<a:chOff x="100000" y="200000"/><a:chExt cx="8000000" cy="6000000"/></a:xfrm></p:grpSpPr>'+content+'</p:grpSp>';
  await append("ppt/slides/slide2.xml","</p:spTree>",
    group(38,caption(39,"Reflected label").replace("<a:xfrm>",'<a:xfrm rot="1800000">'))
      .replace("<a:xfrm>",'<a:xfrm rot="5400000" flipH="1">')+
    group(30,group(31,caption(32,"Nested label"),300000,400000,8000000))+
    group(33,caption(35,"Invisible group"),0,0,4000000,1));
  await append("ppt/slideLayouts/slideLayout4.xml","</p:spTree>",group(22,caption(8,"Layout caption"))+caption(9,"Invisible").replace('name="Sample"','hidden="1" name="Sample"'));
  const input=path.join(dir,"LayoutInput.pptx");
  fs.writeFileSync(input,await zip.generateAsync({type:"nodebuffer"}));
  await load(input);
  await p.locator(".slides .item").nth(2).waitFor();
  const art=p.locator(".slides [data-decoration]");
  assert.equal(await art.count(),3);
  assert.equal(await p.locator(".slides .item").count(),3);
  await art.locator("img").evaluate(img=>img.decode());
  assert.equal(await art.last().textContent(),"Layout caption");
  await p.getByText("Slide master",{exact:true}).click();
  const hide=p.getByLabel("Hide inherited artwork");
  await hide.check();
  assert.equal(await art.count(),0);
  await hide.uncheck();
  assert.equal(await art.count(),3);
  assert.equal(await art.nth(1).evaluate(e=>e.style.rotate),"45deg");
  const local=p.locator(".slides .item").nth(2);
  await local.click();
  const rotation=p.getByLabel("Object rotation");
  await rotation.fill("30");
  await p.getByRole("button",{name:"Rotate 90°",exact:true}).click();
  await p.getByRole("button",{name:"Flip vertical",exact:true}).click();
  assert.equal(await local.evaluate(e=>e.style.rotate),"120deg");
  assert.equal(await local.evaluate(e=>e.style.scale),"1 -1");
  await p.getByRole("button",{name:"Reset orientation",exact:true}).click();
  assert.equal(await rotation.inputValue(),"0");
  await rotation.fill("-30");
  await p.getByRole("button",{name:"Flip horizontal",exact:true}).click();
  await p.getByLabel("Project name",{exact:true}).fill("ResolvedLayout");
  const png=await save("ResolvedLayout","png");
  // A 480 x 72 point master bar turns about its centre at (240,477).
  const samples=await p.evaluate(async data=>{
    const img=new Image();
    img.src="data:image/png;base64,"+data;
    await img.decode();
    const canvas=document.createElement("canvas");
    canvas.width=img.width;
    canvas.height=img.height;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(img,0,0);
    const pixel=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
    return [pixel(480,800),pixel(120,1000)];
  },png.toString("base64"));
  assert.deepEqual(samples,[[0,85,118,255],[244,246,249,255]]);
  console.log("Rotated master artwork PNG pixel checks passed");
  const out=await save("ResolvedLayout","pptx");
  const xml=await out.file("ppt/slides/slide1.xml").async("string");
  const allShapes=xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g);
  assert.equal(allShapes.length,5);
  assert.match(allShapes[0],/005576/);
  assert.match(allShapes[1],/Layout caption/);
  assert.match(xml,/<p:pic>/);
  assert.match(allShapes[1],/x="1000000" y="3200000"/);
  assert.match(allShapes[1],/cx="3048000" cy="457200"/);
  const second=await out.file("ppt/slides/slide2.xml").async("string");
  assert.equal(second.match(/<p:grpSp>/g)?.length,3);
  const ids=Array.from(second.matchAll(/<p:cNvPr id="(\d+)"/g),m=>m[1]);
  assert.ok(ids.length>6);
  assert.equal(new Set(ids).size,ids.length);
  const nested=second.match(/<p:sp>[\s\S]*?<\/p:sp>/g).at(-1);
  const reflected=second.match(/<p:sp>[\s\S]*?<\/p:sp>/g).at(-2);
  assert.match(reflected,/Reflected label/);
  assert.match(reflected,/x="47400" y="2247400"/);
  assert.match(reflected,/rot="3600000"/);
  assert.match(reflected,/flipH="1"/);
  assert.match(xml,/<p:pic>[\s\S]*?flipV="1"[^>]*rot="2700000"/);
  assert.match(allShapes.at(-1),/rot="-1800000"/);
  assert.match(allShapes.at(-1),/flipH="1"/);
  assert.match(nested,/Nested label/);
  assert.match(nested,/x="1100000" y="1950000"/);
  assert.match(nested,/cx="3048000" cy="228600"/);
  assert.doesNotMatch(second,/Layout caption|<p:pic>|Invisible/);
  const shapes=allShapes.slice(-3);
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
  await p.getByRole("button",{name:"New slide",exact:true}).first().click();
  assert.equal(await art.count(),3);
  assert.equal(await p.locator(".slides .item").count(),0);
  await p.getByText("Make artwork editable",{exact:true}).click();
  assert.equal(await art.count(),0);
  assert.equal(await p.locator(".slides .item").count(),3);
  await p.locator(".prStudio .rail button").first().click();
  assert.equal(await art.count(),3);
  assert.equal(await p.locator(".slides .item").count(),3);
  const objects=p.locator(".slides .item");
  const button=name=>p.getByRole("button",{name,exact:true});
  const left=p.getByLabel("Left",{exact:true});
  const x=async i=>Math.round(await objects.nth(i).evaluate(el=>parseFloat(el.style.left)*9.6));
  await objects.first().click();
  await button("Group with next").click();
  assert.equal(await p.locator(".slides .grouped").count(),1);
  await left.fill("92");
  assert.deepEqual(await Promise.all([x(0),x(1),x(2)]),[92,120,50]);
  await button("Group with next").click();
  assert.equal(await p.locator(".slides .grouped").count(),2);
  await button("Ungroup").click();
  assert.equal(await p.locator(".slides .grouped").count(),1);
  await button("Bring to front").click();
  assert.deepEqual(await Promise.all([x(0),x(1),x(2)]),[50,92,120]);
  await p.getByLabel("Project name",{exact:true}).fill("GroupedLayout");
  const grouped=await save("GroupedLayout","pptx");
  assert.match(await grouped.file("ppt/presentation.xml").async("string"),/cx="12192000" cy="6858000"/);
  const slide=await grouped.file("ppt/slides/slide1.xml").async("string");
  assert.match(slide,/<p:grpSp><p:nvGrpSpPr>[\s\S]*?<p:grpSpPr>[\s\S]*?Inherited title[\s\S]*?Inherited body[\s\S]*?<\/p:grpSp>/);
  await p.getByTitle("Home",{exact:true}).click();
  await load(path.join(dir,"GroupedLayout.pptx"));
  await objects.nth(4).click();
  assert.deepEqual(await Promise.all([x(3),x(4),x(5)]),[50,92,120]);
  assert.equal(await p.locator(".slides .grouped").count(),1);
  await left.fill("102");
  assert.equal(await x(5),130);
  await button("Ungroup").click();
  await left.fill("112");
  assert.equal(await x(5),130);
  const home=()=>p.getByTitle("Home",{exact:true}).click();
  const ratio=async value=>{
    const box=await p.locator(".slides .slide").boundingBox();
    assert.ok(Math.abs(box.width/box.height-value)<0.005);
  };
  await home();
  const pres=await zip.file("ppt/presentation.xml").async("string");
  zip.file("ppt/presentation.xml",pres.replace("12192000","9144000"));
  const standard=path.join(dir,"StandardInput.pptx");
  fs.writeFileSync(standard,await zip.generateAsync({type:"nodebuffer"}));
  await load(standard);
  await objects.nth(2).waitFor();
  await ratio(4/3);
  assert.equal(await objects.first().evaluate(el=>parseFloat(el.style.left)),10);
  await p.getByLabel("Project name",{exact:true}).fill("StandardOutput");
  const retained=await save("StandardOutput","pptx");
  assert.match(await retained.file("ppt/presentation.xml").async("string"),/cx="9144000" cy="6858000"/);
  await p.locator(".prNav nav").getByText("Design",{exact:true}).click();
  await button("Slide size").click();
  await p.getByLabel("Slide size preset").selectOption({label:"Portrait"});
  await button("Resize all slides").click();
  await ratio(9/16);
  await p.getByLabel("Project name",{exact:true}).fill("PortraitOutput");
  const portrait=await save("PortraitOutput","pptx");
  assert.match(await portrait.file("ppt/presentation.xml").async("string"),/cx="6858000" cy="12192000"/);
  const image=await save("PortraitOutput","png");
  assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],[1080,1920]);
  await home();
  await load(path.join(dir,"PortraitOutput.pptx"));
  await objects.nth(2).waitFor();
  await ratio(9/16);
  await p.locator(".prNav nav").getByText("Design",{exact:true}).click();
  await button("Slide size").click();
  await p.getByLabel("Slide width in inches").fill("8.5");
  await p.getByLabel("Slide height in inches").fill("11");
  await button("Resize all slides").click();
  await ratio(8.5/11);
  await p.locator(".prNav nav").getByText("Home",{exact:true}).click();
  await button("New slide").first().click();
  await ratio(8.5/11);
  console.log("PPTX 4:3 preservation, portrait PNG and PPTX reopen, custom size and new slide passed");
  console.log("PPTX native groups, nested ungroup, layer order and linked movement after reopen passed");
  console.log("PPTX group rotation, inherited image flips and object orientation controls passed");
  console.log("PPTX nested group positions, extents, layout graphics and hidden groups passed");
  console.log("PPTX artwork import, visibility, image decoding, export and detachment passed");
  console.log("PPTX layout and master geometry, theme, font and local overrides passed");
}
