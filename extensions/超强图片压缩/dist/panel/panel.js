"use strict";exports.template=`
&nbsp&nbsp<ui-checkbox value="true">开启自动压缩 (在 Creator 构建完成后即自动开始压缩)</ui-checkbox><br/>
&nbsp&nbsp<ui-label class="inputLabel" value="要压缩的资源目录"></ui-label>
<ui-file class="inputDir" type="directory"></ui-file><br/>
&nbsp&nbsp<ui-label value="输出缓存目录"></ui-label>
<ui-file class="outDir" type="directory"></ui-file><br/>
&nbsp&nbsp<ui-label value="要压缩的图片类型 (默认为 PNG 和 JPG，中间以','分隔，例如：png,jpg)"></ui-label>
&nbsp&nbsp&nbsp&nbsp<ui-input class="fileExts" value="png,jpg"></ui-input><br/>
&nbsp&nbsp<ui-label value="要压缩的单张图片大小限制 (默认为仅压缩 20K-10M 之间的图片)"></ui-label><br/>
&nbsp&nbsp&nbsp&nbsp<ui-label value="最小不低于"></ui-label>
<ui-num-input class="minSize" value="0.02"></ui-num-input>
<ui-label value="MB"></ui-label>
&nbsp&nbsp&nbsp&nbsp&nbsp&nbsp<ui-label value="最大不超过"></ui-label>
<ui-num-input class="maxSize" value="10"></ui-num-input>
<ui-label value="MB"></ui-label><br/>
&nbsp&nbsp<ui-label value="要排除的文件名 (可不填。无需全名，关键字即可，如有多个中间以','分隔，例如: abc,xyz)"></ui-label>
&nbsp&nbsp&nbsp&nbsp<ui-input class="ignoreNames" value=""></ui-input><br/>
<br/>&nbsp&nbsp<ui-button>保存</ui-button>
`,exports.style=`
ui-checkbox {margin 55px 5% 5px;width:80%}
ui-file {margin 55px 5% 5px;width:80%}
ui-input {margin 55px 5% 5px;width:70%}
ui-num-input {margin 55px 5% 5px;width:8%}
ui-button {margin 5px 5% 5px;}
`,exports.$={isAutoStart:"ui-checkbox",inputLabel:".inputLabel",inputDir:".inputDir",outDir:".outDir",fileExts:".fileExts",minSize:".minSize",maxSize:".maxSize",ignoreNames:".ignoreNames",btn:"ui-button"},exports.mothids={},exports.listeners={};const fs=require("fs");function savePath(e,i){i&&0<i.length&&(fs.existsSync(i)?(Editor.Profile.setProject("imager",e,i),console.log(`Success to save, key=${e}, path=`+i)):console.error(`Failed to save, key=${e}, path=${i} no exist`))}function saveValue(e,i){if(!e)return console.log("getValue: Invalid key"),"";Editor.Profile.setProject("imager",e,i),console.log(`Success to save: key=${e}, value=`+i)}async function readValue(e,i){let a="";return a=e&&(a=await Editor.Profile.getProject("imager",e),console.log(`readValue: key=${e}, value=`+a),null==a)?i||"":a}function updateInput(e,i){e&&(e.$.inputDir.disabled="1"==i)}exports.ready=async function(){this.$.isAutoStart.addEventListener("confirm",()=>{updateInput(this,this.$.isAutoStart.value)}),this.$.btn.addEventListener("confirm",()=>{savePath("inputDir",this.$.inputDir.value),saveValue("outDir",this.$.outDir.value),saveValue("exts",this.$.fileExts.value),saveValue("ignores",this.$.ignoreNames.value),saveValue("minSize",this.$.minSize.value),saveValue("maxSize",this.$.maxSize.value),saveValue("isAutoStart",this.$.isAutoStart.value?"1":"0"),Editor.Panel.close("imager.setPathPanel")});var e=await readValue("isAutoStart","1");this.$.isAutoStart.value="1"==e,updateInput(this,this.$.isAutoStart.value),this.$.inputDir.value=await readValue("inputDir"),this.$.outDir.value=await readValue("outDir"),this.$.fileExts.value=await readValue("exts","png,jpg"),this.$.ignoreNames.value=await readValue("ignores"),this.$.minSize.value=await readValue("minSize","0.02"),this.$.maxSize.value=await readValue("maxSize","10")},exports.beforeClose=async function(){},exports.close=async function(){};