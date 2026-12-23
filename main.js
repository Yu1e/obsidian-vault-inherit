const __adapter=(()=>{const module={exports:{}};
const fs=require('node:fs/promises'),p=require('node:path'),{randomUUID}=require('node:crypto');
const missing=()=>Object.assign(Error('Not found'),{name:'NotFoundError'});
function safe(n){if(typeof n!=='string'||!n||n==='.'||n==='..'||/[\\/:<>|"*?\x00-\x1f]/.test(n)||/[. ]$/.test(n))throw Error('Недопустимый путь');return n}
async function stat(f){try{return await fs.lstat(f)}catch(e){if(e.code==='ENOENT')throw missing();throw e}}
class Dir {
 constructor(root,parts=[],guard=null){this.root=root;this.parts=parts;this.guard=guard;this.kind='directory'}
 async checked(){let d=this.root;for(const n of this.parts){d=p.join(d,n);let s=await stat(d);if(s.isSymbolicLink()||!s.isDirectory())throw Error('Ссылка или неподходящий каталог: '+d)}return d}
 async getDirectoryHandle(n,{create=false}={}){safe(n);let parent=await this.checked(),f=p.join(parent,n);try{const s=await stat(f);if(s.isSymbolicLink()||!s.isDirectory())throw Error('Ссылка или неподходящий каталог: '+f)}catch(e){if(e.name!=='NotFoundError'||!create)throw e;if(!this.guard)throw Error('Источник доступен только для чтения');await this.guard();await fs.mkdir(f);if((await stat(f)).isSymbolicLink())throw Error('Ссылка: '+f)}return new Dir(this.root,[...this.parts,n],this.guard)}
 async getFileHandle(n,{create=false}={}){safe(n);const d=await this.checked(),f=p.join(d,n);try{const s=await stat(f);if(s.isSymbolicLink()||!s.isFile())throw Error('Ссылка или неподходящий файл: '+f)}catch(e){if(e.name!=='NotFoundError'||!create)throw e;if(!this.guard)throw Error('Источник доступен только для чтения')}return new File(this,n)}
 async *entries(){let d=await this.checked();for(const e of await fs.readdir(d,{withFileTypes:true})){yield [e.name,{kind:e.isDirectory()?'directory':e.isFile()?'file':'link'}]}}
 async removeEntry(n){if(!this.guard)throw Error('Источник доступен только для чтения');await this.guard();let f=p.join(await this.checked(),safe(n));let s=await stat(f);if(s.isSymbolicLink()||!s.isFile())throw Error('Откат остановлен: '+f);await fs.unlink(f)}
}
class File{
 constructor(dir,n){this.dir=dir;this.n=n;this.kind='file'}
 async path(){return p.join(await this.dir.checked(),this.n)}
 async getFile(){let f=await this.path(),s=await stat(f);if(s.isSymbolicLink()||!s.isFile())throw Error('Ссылка или неподходящий файл: '+f);if(s.size>64*1024*1024)throw Error('Слишком большой файл: '+f);let b=await fs.readFile(f);return {size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}}
 async createWritable(){if(!this.dir.guard)throw Error('Источник доступен только для чтения');const that=this;let tmp=null;return {async write(data){await that.dir.guard();const dest=await that.path();tmp=p.join(p.dirname(dest),'.yule-sync-'+randomUUID()+'.tmp');await fs.writeFile(tmp,data,{flag:'wx'})},async close(){await that.dir.guard();const dest=await that.path();try{const s=await stat(dest);if(s.isSymbolicLink()||!s.isFile())throw Error('Опасная замена: '+dest)}catch(e){if(e.name!=='NotFoundError')throw e}await fs.rename(tmp,dest);tmp=null},async abort(){if(tmp){await fs.unlink(tmp).catch(()=>{});tmp=null}}}}
}
module.exports={Dir};

return module.exports;})();
const __core=(policy={})=>{const module={exports:{}};
const crypto=require("node:crypto").webcrypto;

"use strict";
const noData=policy.noData??[];
const scalarFields=policy.scalarFields??{};
const exactOnly=policy.exactOnly??["note-toolbar","substitutions"];
const codeOnly=policy.codeOnly??["templater-obsidian","yule-podkleyka","notebook-navigator","recent-files-obsidian","recent-notes"];
const selectFields=policy.selectFields??{};
const allowed=[...new Set([...noData,...Object.keys(scalarFields),"obsidian-style-settings","obsidian-list-callouts",...exactOnly,...codeOnly,...Object.keys(selectFields)])].sort();
const initiallyOff=new Set(policy.initiallyOff??allowed);
const codeOnlySet=new Set(codeOnly);
const protectedGeneric=new Set(["yule-auth","writer-stats","novel-word-count"]);
const editorFields="alwaysUpdateLinks autoConvertHtml autoPairBrackets autoPairMarkdown livePreview newLinkFormat openBehavior propertiesInDocument readableLineLength showIndentGuide showInlineTitle showLineNumber showUnsupportedFiles smartIndentList spellcheck strictLineBreaks tabSize useMarkdownLinks useTab vimMode".split(" ");
const appearanceFields="accentColor baseFontSize baseFontSizeAction interfaceFontFamily nativeMenus showRibbon showViewHeader textFontFamily theme".split(" ");
const staleSnippets=new Set(policy.staleSnippets??[]);
const legacyTemplateMap=policy.legacyTemplateMap??{};
const legacyTemplateTargets=new Set(Object.keys(legacyTemplateMap));
const templateRoot=policy.templateRoot??"Templates",scriptRoot=policy.scriptRoot??"Scripts",attachmentRoot=policy.attachmentRoot??"Attachments";
const enc=new TextEncoder(),dec=new TextDecoder();
const calloutOriginalSha=new Set(policy.calloutOriginalSha??[]);
const calloutPatchMain=policy.calloutPatchMain;
const calloutPatchManifest=policy.calloutPatchManifest;
const bytesFromB64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));

const validPart=v=>typeof v==="string"&&v.length>0&&v!=="."&&v!==".."&&!/[\\/:<>|"*?\u0000-\u001f]/.test(v)&&!/[. ]$/.test(v);
const idOk=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(v)&&v!=="."&&v!=="..";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const typ=v=>Array.isArray(v)?"array":v===null?"null":typeof v;
const object=v=>Object.assign(Object.create(null),v||{});
function cleanParts(path){let p=path.split("/");if(!p.every(validPart))throw Error("Некорректный путь");return p}
const safeRoot=x=>typeof x==="string"&&x.length>0&&x.split("/").every(p=>validPart(p)&&!p.startsWith("."));
const inside=(path,root)=>safeRoot(root)&&path.startsWith(root+"/");
function serviceDependency(path){
 const a=path.split("/");
 return a.every(validPart)&&(
   inside(path,templateRoot)&&/\.md$/i.test(a.at(-1))||
   inside(path,scriptRoot)&&/\.(?:js|ts|md)$/i.test(a.at(-1)));
}
function permitted(path,selected=[]){
 const p=cleanParts(path);
 if(p[0]==="plugins"&&p[1]?.toLowerCase()==="yule-podkleyka")return p.length===3&&["main.js","styles.css","manifest.json"].includes(p[2]);
 if(serviceDependency(path)||legacyTemplateTargets.has(path))return true;
 if(p.length===1)return ["app.json","appearance.json","hotkeys.json","community-plugins.json"].includes(p[0]);
 if(p[0]==="plugins"&&p.length===3&&idOk(p[1])&&p[1].toLowerCase()!=="yule-vault-inherit"&&(allowed.includes(p[1])||selected.includes(p[1])))return ["manifest.json","main.js","styles.css","data.json"].includes(p[2])&&!(protectedGeneric.has(p[1].toLowerCase())&&p[1]!=="yule-auth"&&p[2]==="data.json");
 if(p[0]==="snippets"&&p.length===2)return /\.css$/i.test(p[1]);
 if(p[0]==="themes"&&p.length===3)return ["manifest.json","theme.css"].includes(p[2]);
 return false;
}
async function dirAt(root,parts,create=false){let d=root;for(const p of parts)d=await d.getDirectoryHandle(p,{create});return d}
async function getBytes(root,path){
 const p=cleanParts(path),name=p.pop();
 try{const dir=await dirAt(root,p);const f=await (await dir.getFileHandle(name)).getFile();if(f.size>64*1024*1024)throw Error("Слишком большой файл: "+path);return new Uint8Array(await f.arrayBuffer());}
 catch(e){if(e.name==="NotFoundError")return null;throw e}
}
function json(bytes,path){if(bytes===null)return null;try{return JSON.parse(dec.decode(bytes).replace(/^\uFEFF/,""))}catch{throw Error("Повреждён JSON: "+path)}}
const jsonBytes=v=>enc.encode(JSON.stringify(v,null,2)+"\n");
function byteEqual(a,b){if(a===null||b===null)return a===b;if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true}
async function hash(a){if(a===null)return null;return [...new Uint8Array(await crypto.subtle.digest("SHA-256",a))].map(x=>x.toString(16).padStart(2,"0")).join("")}
function canon(v){if(Array.isArray(v))return "["+v.map(canon).join(",")+"]";if(plain(v))return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canon(v[k])).join(",")+"}";return JSON.stringify(v)}
const equal=(a,b)=>canon(a)===canon(b);
async function putBytes(root,path,bytes){const p=cleanParts(path),name=p.pop(),dir=await dirAt(root,p,true);const h=await dir.getFileHandle(name,{create:true}),w=await h.createWritable();try{await w.write(bytes);await w.close()}catch(e){try{await w.abort()}catch{}throw e}if(!byteEqual(await getBytes(root,path),bytes))throw Error("Проверка записи не прошла: "+path)}
async function removeFile(root,path){const p=cleanParts(path),name=p.pop(),dir=await dirAt(root,p);await dir.removeEntry(name)}
async function names(root,path){try{const d=path?await dirAt(root,cleanParts(path)):root,a=[];for await(const [name,handle] of d.entries())a.push([name,handle.kind]);return a}catch(e){if(e.name==="NotFoundError")return [];throw e}}
async function readJson(root,path){return json(await getBytes(root,path),path)}
function targetLocation(t,path,targetVault){if(serviceDependency(path)||legacyTemplateTargets.has(path)){if(!targetVault)throw Error("Нет доступа к хранилищу для шаблона");return targetVault}return t}
async function targetBytes(t,path,targetVault){return getBytes(targetLocation(t,path,targetVault),path)}
async function putTarget(t,path,bytes,targetVault){return putBytes(targetLocation(t,path,targetVault),path,bytes)}
async function removeTarget(t,path,targetVault){return removeFile(targetLocation(t,path,targetVault),path)}
function replacePathToken(text,oldPath,newPath){let at=0;while(true){const i=text.indexOf(oldPath,at);if(i<0)return text;const before=i===0?"":text[i-1],after=text[i+oldPath.length]??"";if((!before||!/[\p{L}\p{N}_/%.-]/u.test(before))&&(!after||!/[\p{L}\p{N}_/%.-]/u.test(after))){text=text.slice(0,i)+newPath+text.slice(i+oldPath.length);at=i+newPath.length;}else at=i+oldPath.length;}}
function remapStrings(v,map){if(typeof v==="string"){let r=v;for(const [a,b] of Object.entries(map)){r=replacePathToken(r,a,b);const ea=encodeURIComponent(a),eb=encodeURIComponent(b);r=replacePathToken(r,ea,eb)}return r}if(Array.isArray(v))return v.map(x=>remapStrings(x,map));if(plain(v)){const r=object({});for(const [k,x] of Object.entries(v))r[k]=remapStrings(x,map);return r}return v}

function version(v){const m=typeof v==="string"&&v.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:([-+][A-Za-z0-9.-]+))?$/);return m?[+m[1],+(m[2]||0),+(m[3]||0),m[4]||""]:null}
function newer(a,b){const x=version(a),y=version(b);if(!x||!y)return null;for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];if(x[3]===y[3])return false;if(!x[3])return true;if(!y[3])return false;return null}
function mergeKeys(a,b,keys,skip=[]){
 if(!plain(a)||!(b===null||plain(b)))throw Error("Неизвестный формат настроек");
 const r=object(b);
 for(const k of keys)if(own(a,k)&&!skip.includes(k)){
   if(["__proto__","constructor","prototype"].includes(k))continue;
   if(own(r,k)&&typ(r[k])!==typ(a[k]))continue;
   r[k]=a[k];
 }
 return r;
}
function checkedKeys(s,t){
 if(!Array.isArray(s)||!s.every(idOk)||new Set(s.map(x=>x.toLowerCase())).size!==s.length||!Array.isArray(t)||!t.every(idOk)||new Set(t.map(x=>x.toLowerCase())).size!==t.length)throw Error("Не удалось прочитать список включённых плагинов");
 return {s:new Set(s),t:new Set(t)};
}
function dependencyRefs(values){
 const paths=new Set(),users=new Set(),external=new Set();
 const accept=x=>{
   if(typeof x!=="string")return;
   let v=x.trim().replace(/^\[\[/,"").replace(/\]\]$/,"").replace(/\\/g,"/");
   try{v=decodeURIComponent(v)}catch{}
   v=v.replace(/^templater-obsidian:(?:insert-|create-)?/,"");
   if(serviceDependency(v))paths.add(v);
 };
 function visit(x){
   if(Array.isArray(x)){x.forEach(visit);return}
   if(plain(x)){
     for(const [key,value] of Object.entries(x)){
       if(typeof value==="string"&&(key==="sourceFile"||value.startsWith("templater-obsidian:"))){
         let v=value.trim().replace(/^templater-obsidian:(?:insert-|create-)?/,"").replace(/\\/g,"/");
         try{v=decodeURIComponent(v)}catch{}
         if(v.includes("/")&&v.split("/").every(validPart)&&/\.(?:md|js|ts)$/i.test(v)&&!serviceDependency(v))external.add(v);
       }
       visit(value)
     }
     return
   }
   if(typeof x!=="string")return;
   accept(x);
   for(const m of x.matchAll(/["']([^"'\r\n]+?\.(?:md|js|ts))["']/gi))accept(m[1]);
   for(const m of x.matchAll(/\btp\.user\.([\p{L}\p{N}_-]+)|\btp\.user\[\s*["']([\p{L}\p{N}_-]+)["']\s*\]/gu))users.add(m[1]||m[2]);
 }
 visit(values);
 return {paths:[...paths].sort(),users:[...users].sort(),external:[...external].sort()};
}
function registeredTemplatePath(x){
 const r=dependencyRefs(x).paths.filter(p=>inside(p,templateRoot));
 return r.length===1?r[0]:null;
}
async function fileExists(root,path){const a=cleanParts(path),n=a.pop();try{await (await dirAt(root,a)).getFileHandle(n);return true}catch(e){if(e.name==="NotFoundError")return false;throw e;}}
async function planSync(s,t,opt,snippetsRoot=null,targetVault=null,sourceVault=null){
 const plan=[],notes=[],blockers=[],enabled=[],protectedData=[],srcEnabledJson=await readJson(s,"community-plugins.json"),dstEnabledJson=await readJson(t,"community-plugins.json"),sets=checkedKeys(srcEnabledJson,dstEnabledJson);
 const targetEnabled=new Set(sets.t);const activeTemplateMap=object({});
 const selected=[...new Set(opt.plugins)].filter(id=>idOk(id)&&id.toLowerCase()!=="yule-vault-inherit");
 const modes=opt.pluginModes||{};
 const scripts=new Set();
 let templaterRefs=new Set();
 const add=async(path,bytes)=>{
   if(!permitted(path,selected))throw Error("Файл вне разрешённого списка: "+path);
   if(bytes===null)return;
   const before=await targetBytes(t,path,targetVault);
   if(!byteEqual(before,bytes))plan.push({path,before,after:bytes});
 };
 const addJ=async(path,value)=>{
   const before=await getBytes(t,path),old=json(before,path);if(before!==null&&equal(old,value))return;await add(path,jsonBytes(value));
 };
 // In independent plug-in units, stage changes and only then append to global plan.
 for(const id of selected){
   const mode=own(modes,id)?modes[id]:allowed.includes(id)?"managed":"skip";
   if(mode==="skip"||!sets.s.has(id)){notes.push(id+": не включён в основном или исключён, оставлен без изменений");continue;}
   if(!["managed","code","full"].includes(mode)||mode==="managed"&&!allowed.includes(id)||mode==="full"&&(allowed.includes(id.toLowerCase())||protectedGeneric.has(id.toLowerCase())&&id!=="yule-auth")){blockers.push(id+": неизвестный или небезопасный режим");continue;}
   const generic=mode!=="managed";
   const start=plan.length,base="plugins/"+id+"/";
   try{
    let srcManifestBytes=await getBytes(s,base+"manifest.json"),sm=json(srcManifestBytes,base+"manifest.json"),main=await getBytes(s,base+"main.js");const css=await getBytes(s,base+"styles.css");
    if(!sm||sm.id!==id||!version(sm.version)||!main||main.length===0)throw Error("неполный или неподтверждённый код");
    if(!generic&&id==="yule-paragraph-callouts-plus"&&sm.version==="2.0"){
      const normalized=enc.encode(dec.decode(main).replace(/\r\n/g,"\n"));
      if(!calloutPatchMain||!calloutPatchManifest||!calloutOriginalSha.has(await hash(normalized)))throw Error("исходный main.js отличается от версии, проверенной для обновления; не трогаю");
      main=bytesFromB64(calloutPatchMain);srcManifestBytes=bytesFromB64(calloutPatchManifest);sm=json(srcManifestBytes,base+"manifest.json");
      notes.push(id+": локальное обновление 2.0 → 2.0.2 только в целевое хранилище; основное не меняется");
    }

    const entries=await names(s,"plugins/"+id);
    const ignored=entries.filter(([n,k])=>k==="file"&&(/^(readme(?:-[a-z]{2})?\.md|license(?:\.md|\.txt)?|demo(?:en)?\.png)$/i.test(n)||/^(?:main \(\d+\)\.js|(?:data|manifest) \(\d+\)\.json)$/i.test(n)||css!==null&&/^styles \(\d+\)\.css$/i.test(n)));
    const codeOnlyJournal=id.toLowerCase()==="yule-podkleyka";
    const extra=entries.filter(([n,k])=>!(codeOnlyJournal&&k==="directory"&&n==="recovery")&&!(id.toLowerCase()==="yule-auth"&&((k==="directory"&&n==="db")||(k==="file"&&n==="authorship-db.json")))&&!["manifest.json","main.js","styles.css","data.json"].includes(n)&&!ignored.some(x=>x[0]===n));
    if(ignored.length)notes.push(id+": пропущены справочные файлы и конфликтные копии: "+ignored.map(x=>x[0]).join(", "));
    if(extra.length)throw Error("дополнительные файлы/каталоги: "+extra.slice(0,20).map(([n,k])=>n+(k==="directory"?"/":"")).join(", ")+(extra.length>20?" и ещё "+(extra.length-20):"")+"; не трогаю");
    const dm=await readJson(t,base+"manifest.json");
    if(dm!==null&&(dm.id!==id||newer(dm.version,sm.version)!==false))throw Error("версия назначения новее или не сравнима");
    if(css===null&&await getBytes(t,base+"styles.css")!==null)throw Error("в назначении есть отдельный styles.css");
    const sd=codeOnlyJournal||mode==="code"?null:await readJson(s,base+"data.json"),td=codeOnlyJournal||mode==="code"?null:await readJson(t,base+"data.json");
    let next;
    if(generic){
      if(mode==="full"&&sd!==null)next=sd;
      notes.push(id+": "+(mode==="full"?"код и настройки основного":"только код; данные целевое хранилище сохранены"));
    }else if(id==="note-toolbar"){
      if(!plain(sd)||!Array.isArray(sd.toolbars))throw Error("не распознаны панели Note Toolbar");
      let localMap=object({});
      if(targetVault&&sourceVault){
        const tp=await readJson(s,"plugins/templater-obsidian/data.json");
        const hotkeys=opt.hotkeys?await readJson(s,"hotkeys.json"):null;
        const refs=dependencyRefs([sd.toolbars,Object.keys(hotkeys||{}).filter(x=>x.startsWith("templater-obsidian:"))]);
        for(const path of refs.external)if(!await fileExists(targetVault,path))notes.push(id+": возможная отсутствующая зависимость вне заданных каталогов шаблонов и сценариев: "+path);
        const pending=[...refs.paths],seen=new Set(),userNames=new Set();
        const queueUser=names=>{for(const n of names)if(!userNames.has(n)){userNames.add(n);pending.push(scriptRoot+"/"+n+".js");}};
        queueUser(refs.users);
        while(pending.length){
          const path=pending.shift();if(seen.has(path))continue;seen.add(path);
          if(seen.size>200)throw Error("слишком много зависимостей Note Toolbar; проверь список");
          const original=await getBytes(sourceVault,path);
          const dst=await targetBytes(t,path,targetVault);
          if(original===null&&dst===null){
             if(refs.paths.includes(path))notes.push(id+": устаревшая ссылка, файл отсутствует в обоих хранилищах: "+path);
             else notes.push(id+": не найден исходный шаблон или сценарий "+path);
             continue;
           }
          if(original===null)notes.push(id+": исходник отсутствует; сохранена локальная зависимость "+path);
          if(original!==null){
            if(dst===null||byteEqual(dst,original)||await wasManaged(t,path,targetVault))await add(path,original);
            else notes.push(id+": локальный файл изменён, сохранён "+path);
          }
          if(inside(path,templateRoot)){
            localMap[path]=path;
            if(Array.isArray(tp?.enabled_templates_hotkeys)&&tp.enabled_templates_hotkeys.some(x=>registeredTemplatePath(x)===path))templaterRefs.add(path);
          }else scripts.add(path);
          const sub=dependencyRefs(dec.decode(original??dst));
          for(const d of sub.paths)if(!seen.has(d))pending.push(d);
          queueUser(sub.users);
          notes.push(id+": зависимость "+path);
        }
        // A templater button only functions when that plugin is itself available.
        if(templaterRefs.size&&(!selected.includes("templater-obsidian")||modes["templater-obsidian"]==="code")&&!sets.t.has("templater-obsidian"))
          notes.push(id+": возможная отсутствующая зависимость: Templater (выбери согласованный режим)");
      }
      next=remapStrings(sd,localMap);
      Object.assign(activeTemplateMap,localMap);
      notes.push(id+": перенос "+sd.toolbars.length+" панелей и их правил; динамические сценарии требуют проверки после запуска");
    }else if(id==="always-color-text"){
      if(sm.version!=="1.18.4")throw Error("новая версия: необходимо проверить правило ограничения каталога");
      if(!plain(sd)||!Array.isArray(sd.wordEntries)||!Array.isArray(sd.pathRules))throw Error("не распознан формат правил подкраски");
      next=object(sd);
      if(!Array.isArray(policy.scopeFolders)||!policy.scopeFolders.length||!policy.scopeFolders.every(safeRoot))throw Error("не распознан перечень каталогов подкраски");
      const escaped=policy.scopeFolders.map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
      next.pathRules=[{path:"(^(?!(?:"+escaped.join("|")+")(?:/|$)).+)",mode:"exclude",matchType:"regex",type:"file",isFolder:false}];
      next.enabled=true;next.disabledFiles=Array.isArray(td?.disabledFiles)?td.disabledFiles:[];
      next.autoBackupEnabled=false;next.autoBackupLastRun=td?.autoBackupLastRun??0;
      next.autoBackupFolder=td?.autoBackupFolder??"";
      notes.push(id+": "+sd.wordEntries.length+" правил; только согласованные каталоги; настройки автоматического резервирования основного не копируются");
    }else if(id==="yule-paragraph-callouts-plus"){
      if(sm.version!=="2.0.2"||!dec.decode(main).includes("folderScopeMode")||!dec.decode(main).includes("scopeFolders"))throw Error("ожидается версия 2.0.2 с двумя режимами каталогов; пока не обновляю");
      if(!plain(sd)||!Array.isArray(sd.rules)||!Array.isArray(sd.runIn))throw Error("не распознан формат псевдовыносок");
      next=object(sd);delete next.allowedFolders;next.folderScopeMode="include";if(!Array.isArray(policy.scopeFolders)||!policy.scopeFolders.length||!policy.scopeFolders.every(safeRoot))throw Error("не распознан перечень каталогов псевдовыносок");next.scopeFolders=[...policy.scopeFolders];
      notes.push(id+": "+sd.rules.length+" правил, "+sd.runIn.length+" вводных помет; только согласованные каталоги");
    }else if(id==="templater-obsidian"){
      if(!plain(sd))throw Error("не распознаны настройки Templater");
      if(Object.keys(activeTemplateMap).length||scripts.size){
        if(!plain(td)&&td!==null)throw Error("не распознан локальный формат Templater");
        next=mergeKeys(sd,td,["data_version","command_timeout","auto_jump_to_cursor","jump_to_cursor_after_file_name","syntax_highlighting","syntax_highlighting_mobile","intellisense_render"]);
        if(td===null){
          next.trigger_on_file_creation_mode="none";
          next.folder_templates=[];next.file_templates=[];next.startup_templates=[];next.user_scripts_folder="";next.shell_path="";next.templates_pairs=[];
        }
        const registrations=Array.isArray(td?.enabled_templates_hotkeys)?[...td.enabled_templates_hotkeys]:[];
        const mapped=remapStrings(registrations,legacyTemplateMap);
        if(Object.keys(activeTemplateMap).length)next.templates_folder=templateRoot;
        if(scripts.size&&sd.user_scripts_folder===scriptRoot)next.user_scripts_folder=scriptRoot;
        for(const entry of Array.isArray(sd.enabled_templates_hotkeys)?sd.enabled_templates_hotkeys:[]){
          const path=registeredTemplatePath(entry);
          if(path&&templaterRefs.has(path)&&!mapped.some(x=>registeredTemplatePath(x)===path))mapped.push(entry);
        }
        next.enabled_templates_hotkeys=mapped;
        notes.push(id+": нужные регистрации шаблонов; автоматические правила основного не копируются");
      }else notes.push(id+": нет новых зависимостей; код без изменения настроек");
    }else if(codeOnlySet.has(id)){
      // Preserve current settings and working data. New installations start with defaults.
      if(sd!==null&&td===null)notes.push(id+": код установлен, настройки основного не копируются (безопасные значения по умолчанию)");
      else if(td!==null)notes.push(id+": настройки и рабочие данные целевого хранилища сохранены");
    }else if(id==="substitutions"){
      if(!plain(sd)||!plain(sd.meta)||!plain(sd.swap)||!Array.isArray(sd.swap.definitions))throw Error("не распознан формат Substitutions; не трогаю");
      next=sd;
      notes.push(id+": правила автозамены из основного хранилища");
    }else if(id==="unicode-search"){
      // 0.7.x cannot safely bootstrap from a partial data.json. Preserve local history and meta.
      if(sm.version!=="0.7.4" && !equal(sm.version,dm?.version))throw Error("новая версия Unicode Search: проверь обновление вручную; не трогаю");
      if(sd!==null){
        const valid=d=>plain(d)&&plain(d.useHistory)&&plain(d.meta)&&plain(d.pool)&&plain(d.characters)&&plain(d.favorites);
        if(!valid(sd)||!valid(td))throw Error("неполные данные Unicode Search; автоматический перенос остановлен для этого плагина");
        next=mergeKeys(sd,td,["characters","favorites","pool"]);
        notes.push(id+": избранное и фильтры обновляются; история и метаданные целевое хранилище сохранены");
      }
    }else if(own(selectFields,id)){
      if(sd!==null)next=mergeKeys(sd,td,selectFields[id].split(" "));
    }else if(noData.includes(id)){
      if(sd!==null||td!==null)throw Error("появился новый data.json, оставляю нетронутым");
    }else if(id==="obsidian-style-settings"){
      if(sd!==null){
        const keys=Object.keys(sd).filter(k=>k.includes("@@")&&["boolean","string","number"].includes(typeof sd[k]));
        if(!plain(sd)||!keys.length&&Object.keys(sd).length)throw Error("неизвестный формат Style Settings");
        next=mergeKeys(sd,td,keys);
        if(keys.length!==Object.keys(sd).length)notes.push(id+": неизвестные поля пропущены");
      }
    }else if(id==="obsidian-list-callouts"){
      if(sd!==null){
        if(!Array.isArray(sd)||td!==null&&!Array.isArray(td))throw Error("неизвестный формат List Callouts");
        // Preserve independent target rule lists; explicit whole-array migration only if absent.
        if(td===null||equal(sd,td)||await wasManaged(t,base+"data.json"))next=sd;else notes.push(id+": отличаются правила, настройки сохранены отдельно");
      }
    }else if(sd!==null){
      const keys=scalarFields[id].split(" ");
      next=mergeKeys(sd,td,keys);
      if(Object.keys(sd).some(k=>!keys.includes(k)))notes.push(id+": новые поля пропущены");
      if(Object.keys(sd).some(k=>keys.includes(k)&&plain(td)&&own(td,k)&&typ(sd[k])!==typ(td[k])))notes.push(id+": несовместимые типы полей пропущены");
    }
    await add(base+"main.js",main);if(css!==null)await add(base+"styles.css",css);
    await add(base+"manifest.json",srcManifestBytes);
    if(next!==undefined)await addJ(base+"data.json",next);
    if(!codeOnlyJournal&&mode!=="code"&&plan.slice(start).some(x=>x.path.endsWith("main.js")||x.path.endsWith("manifest.json"))&&!plan.slice(start).some(x=>x.path===base+"data.json")){const raw=await getBytes(t,base+"data.json");if(raw!==null)protectedData.push({path:base+"data.json",before:raw});}
    if(!targetEnabled.has(id)){targetEnabled.add(id);enabled.push(id)}
   }catch(e){plan.splice(start);if(id==="note-toolbar"){for(const k of Object.keys(activeTemplateMap))delete activeTemplateMap[k];scripts.clear();templaterRefs.clear();}notes.push(id+": "+e.message);if(generic)blockers.push(id+": "+e.message)}
 }
 let createAttachmentDir=false;
 if(opt.app||opt.attachments){
   const b=await readJson(t,"app.json");
   if(b!==null&&!plain(b))throw Error("Неизвестный формат app.json");
   const a=opt.app?await readJson(s,"app.json"):null;
   const next=a!==null?mergeKeys(a,b,editorFields):object(b);
   if(opt.attachments){
     if(!targetVault)throw Error("Нет доступа к корню целевого хранилища для каталога вложений");
     if(!safeRoot(attachmentRoot))throw Error("Небезопасный каталог вложений");
     try{await dirAt(targetVault,attachmentRoot.split("/"))}catch(e){if(e.name!=="NotFoundError")throw e;createAttachmentDir=true}
     next.attachmentFolderPath=attachmentRoot;
     notes.push("Новые вложения: "+attachmentRoot+" в целевом хранилище."+(createAttachmentDir?" Создать каталог.":" Каталог существует.")+" Прежние вложения не перемещаются.");
   }
   if(a!==null||opt.attachments)await addJ("app.json",next);
 }
 if(opt.appearance){
  const a=await readJson(s,"appearance.json"),b=await readJson(t,"appearance.json");
  if(a!==null){
   const next=mergeKeys(a,b,appearanceFields);
   if(own(a,"cssTheme")&&typeof a.cssTheme==="string"){
     const name=a.cssTheme;
     if(!name)next.cssTheme=name;
     else if(validPart(name)){
       // Theme assets are copied together. Unknown asset layouts are skipped.
       const files=await names(s,"themes/"+name),extras=files.filter(([n])=>!["manifest.json","theme.css","README.md","LICENSE","LICENSE.md","LICENSE.txt"].includes(n));
       const css=await getBytes(s,"themes/"+name+"/theme.css"),manifest=await getBytes(s,"themes/"+name+"/manifest.json");
       if(css&&manifest&&!extras.length){await add("themes/"+name+"/theme.css",css);await add("themes/"+name+"/manifest.json",manifest);next.cssTheme=name}
       else notes.push("Тема: не найдена или требует дополнительных файлов, текущая сохранена");
     }
   }
   if(Array.isArray(a.enabledCssSnippets)){
     const active=new Set();
     const available=snippetsRoot?await names(snippetsRoot,""):await names(s,"snippets");
     const cssNames=available.filter(([n,k])=>k==="file"&&/\.css$/i.test(n)).map(([n])=>n);
     notes.push("Сниппеты: активных в основном "+a.enabledCssSnippets.length+", видимых CSS-файлов "+cssNames.length+(snippetsRoot?" (отдельный каталог)":" (.obsidian/snippets)"));
     if(!cssNames.length&&a.enabledCssSnippets.length)notes.push("Видимые элементы каталога: "+(available.map(([n,k])=>n+(k==="directory"?"/":"")).slice(0,12).join(", ")||"нет"));
     let missing=0,stale=0;
     for(const name of a.enabledCssSnippets){
       if(!validPart(name)){notes.push("Сниппет с необычным именем пропущен");missing++;continue;}
       const expected=name+".css";
       const actual=cssNames.find(n=>n.toLowerCase()===expected.toLowerCase())??(name.toLowerCase().endsWith(".css")?cssNames.find(n=>n.toLowerCase()===name.toLowerCase()):null);
       if(!actual){if(staleSnippets.has(name)){stale++;continue;}notes.push("Не найден сниппет: "+name);missing++;continue;}
       const p="snippets/"+actual,bytes=await getBytes(snippetsRoot??s,snippetsRoot?actual:p);
       if(bytes===null){notes.push("Не найден сниппет: "+name);missing++;continue;}
       await add(p,bytes);active.add(actual.slice(0,-4));
     }
     next.enabledCssSnippets=[...active];
     if(stale)notes.push("Пропущено подтверждённых старых CSS-записей: "+stale+".");
     if(missing){const msg="Не найдено активных CSS-сниппетов: "+missing+".";if(opt.skipMissing)notes.push(msg+" По выбранному правилу отсутствующие файлы пропущены, существующие не удалены.");else blockers.push(msg+" Выбери реальный каталог сниппетов, либо подтверди пропуск отсутствующих.");}
   }
   await addJ("appearance.json",next);
  }
 }
 if(opt.hotkeys){
   const path="hotkeys.json",bytes=await getBytes(s,path);
   if(bytes!==null){
     const a=json(bytes,path),b=await readJson(t,path);
     if(!plain(a)||b!==null&&!plain(b))throw Error("Формат горячих клавиш не распознан");
     if(!Object.values(a).every(v=>Array.isArray(v)&&v.every(k=>plain(k)&&typeof k.key==="string"&&Array.isArray(k.modifiers)&&k.modifiers.every(x=>typeof x==="string"))))throw Error("Неизвестный формат назначений клавиш, перенос остановлен.");
     let remapped=0;const next=object({});
     for(const [cmd,keys] of Object.entries(a)){let n=cmd;if(cmd.startsWith("templater-obsidian:"))n=remapStrings(cmd,activeTemplateMap);if(n!==cmd)remapped++;if(own(next,n))throw Error("Конфликт имён команд шаблонов: "+n);next[n]=keys;}
     notes.push("Горячие клавиши: "+Object.keys(a).length+" назначений основного; прежних в целевом хранилище "+(b?Object.keys(b).length:0)+". Включая отключённые стандартные сочетания."+(remapped?" Скорректированы пути "+remapped+" команд шаблонов.":" Точная копия.")+" Назначения неустановленных плагинов будут неактивны до их установки.");
     await add(path,remapped?jsonBytes(next):bytes);
   }else notes.push("В основном нет hotkeys.json, существующая раскладка не меняется.");
 }
 if(enabled.length)await addJ("community-plugins.json",[...targetEnabled]);
 return {changes:plan,notes,enabled,blockers,protectedData,createAttachmentDir,selected};
}
async function verifyPlan(t,plan,targetVault=null){for(const x of plan.changes){if(!byteEqual(await targetBytes(t,x.path,targetVault),x.before))throw Error("Настройки изменились после проверки: "+x.path+". Выполни проверку снова.")}}
const BACKROOT="yule-sync-backups";
async function applyPlan(t,plan,targetVault=null){
 if(plan.blockers?.length)throw Error(plan.blockers.join("\n"));
 if([...plan.changes,...(plan.protectedData??[])].some(x=>!permitted(x.path,plan.selected??[])))throw Error("Файл вне разрешённого списка");
 await verifyPlan(t,plan,targetVault);
 if(!plan.changes.length&&!plan.createAttachmentDir)return null;
 const folder=new Date().toISOString().replace(/[:.]/g,"-")+"-"+crypto.randomUUID().slice(0,8),base=BACKROOT+"/"+folder;
 const rows=[];
 for(const x of plan.changes){const prev=await hash(x.before),next=await hash(x.after);rows.push({path:x.path,before:prev,after:next});if(x.before!==null)await putBytes(t,base+"/original/"+x.path,x.before)}
 const protectedRows=[];
 for(const x of plan.protectedData??[]){if(!byteEqual(await getBytes(t,x.path),x.before))throw Error("Рабочие данные изменились до переноса: "+x.path);await putBytes(t,base+"/protected/"+x.path,x.before);protectedRows.push({path:x.path,before:await hash(x.before)});}
 const manifest={format:"yule-sync-backup-v1",status:"prepared",rows,protectedRows};
 await putBytes(t,base+"/manifest.json",jsonBytes(manifest));
 await verifyPlan(t,plan,targetVault);
 const done=[];
 try{
    if(plan.createAttachmentDir)await dirAt(targetVault,attachmentRoot.split("/"),true);
    for(const x of plan.changes){if(!byteEqual(await targetBytes(t,x.path,targetVault),x.before))throw Error("Файл изменился во время синхронизации: "+x.path);done.push(x);await putTarget(t,x.path,x.after,targetVault)}
    manifest.status="complete";await putBytes(t,base+"/manifest.json",jsonBytes(manifest));
    return folder;
 }catch(e){
    let rest=0;
    for(const x of done.reverse()){
      try{const cur=await targetBytes(t,x.path,targetVault);if(byteEqual(cur,x.before))continue;if(!byteEqual(cur,x.after)){rest++;continue}if(x.before===null)await removeTarget(t,x.path,targetVault);else await putTarget(t,x.path,x.before,targetVault);}catch{rest++}
    }
    manifest.status=rest?"rollback_incomplete":"rolled_back";
    try{await putBytes(t,base+"/manifest.json",jsonBytes(manifest))}catch{}
    throw Error(e.message+"; "+(rest?"не всё восстановилось, сохранилась резервная копия":"изменения отменены")+". Копия: "+folder)
 }
}
async function wasManaged(t,path,targetVault=null){
 const dirs=(await names(t,BACKROOT)).filter(([n,k])=>k==="directory").map(([n])=>n).sort().reverse();
 for(const n of dirs){if(!validPart(n))continue;const m=await readJson(t,BACKROOT+"/"+n+"/manifest.json");if(m?.format!=="yule-sync-backup-v1"||m.status!=="complete"||!Array.isArray(m.rows))continue;const x=m.rows.find(x=>x.path===path);if(x)return await hash(await targetBytes(t,path,targetVault))===x.after;}
 return false;
}
async function recentBackup(t){
 const dirs=(await names(t,BACKROOT)).filter(([n,k])=>k==="directory"&&/^\d{4}-\d{2}-\d{2}T[\d-]+Z-[a-f0-9]{8}$/.test(n)).map(([n])=>n).sort().reverse();
 for(const n of dirs){const m=await readJson(t,BACKROOT+"/"+n+"/manifest.json");if(m&&m.format==="yule-sync-backup-v1"&&["complete","prepared","rollback_incomplete"].includes(m.status))return {folder:n,m};}
 return null;
}
async function restoreBackup(t,b,targetVault=null){
 const base=BACKROOT+"/"+b.folder,rows=b.m.rows;
 if(!Array.isArray(rows)||rows.some(x=>!plain(x)||!permitted(x.path)||typeof x.after!=="string"||!(x.before===null||typeof x.before==="string")))throw Error("Неизвестный формат резервной копии");
 const prepared=[];
 for(const x of b.m.protectedRows??[]){if(!plain(x)||!permitted(x.path)||typeof x.before!=="string")throw Error("Неизвестный формат защищённой копии");if(await hash(await getBytes(t,x.path))!==x.before)throw Error("После запуска изменились рабочие данные "+x.path+". Автоматический откат остановлен; исходник есть в protected/ резервной копии.");}
 for(const x of rows){
   const cur=await targetBytes(t,x.path,targetVault),currHash=await hash(cur);
   if(currHash===x.before)continue;
   if(currHash!==x.after)throw Error("После синхронизации изменился файл "+x.path+". Автоматический откат остановлен.");
   const old=x.before===null?null:await getBytes(t,base+"/original/"+x.path);
   if(await hash(old)!==x.before)throw Error("Резервная копия повреждена: "+x.path);
   prepared.push({path:x.path,old,expected:x.after});
 }
 for(const x of prepared.reverse()){if(await hash(await targetBytes(t,x.path,targetVault))!==x.expected)throw Error("Файл изменился при откате: "+x.path);if(x.old===null)await removeTarget(t,x.path,targetVault);else await putTarget(t,x.path,x.old,targetVault)}
 b.m.status="restored";await putBytes(t,base+"/manifest.json",jsonBytes(b.m));return prepared.length;
}

module.exports={planSync,applyPlan,verifyPlan,byteEqual,allowed,initiallyOff,readJson,hash,dependencyRefs,idOk};

return module.exports;};
const {Plugin,PluginSettingTab,Setting,Notice,Modal}=require('obsidian');
const fs=require('node:fs/promises'),p=require('node:path'),cp=require('node:child_process'),{promisify}=require('node:util');
const {Dir}=__adapter;let core=__core();
const exec=promisify(cp.execFile);
async function openVault(id){const url='obsidian://open?vault='+encodeURIComponent(id);let shell;try{shell=require('electron').shell}catch{}if(shell&&typeof shell.openExternal==='function')return await shell.openExternal(url);await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command','Start-Process -FilePath $env:YULE_INHERIT_URI'],{windowsHide:true,env:{...process.env,YULE_INHERIT_URI:url}})}
function norm(x){return p.resolve(x).toLowerCase()}
function nested(a,b){let r=p.relative(a,b);return r===''||(!r.startsWith('..'+p.sep)&&r!=='..'&&!p.isAbsolute(r))}
function registryPath(){if(!process.env.APPDATA)throw Error('Поддерживается Windows с обычным каталогом AppData');return p.join(process.env.APPDATA,'obsidian','obsidian.json')}
async function registry(file=registryPath()){let j=JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));if(!j.vaults||typeof j.vaults!=='object')throw Error('Не распознан список хранилищ Obsidian');return Object.entries(j.vaults).filter(([id,v])=>v&&typeof v.path==='string').map(([id,v])=>({id,path:v.path,open:v.open}))}
async function resolvePair(mainPath,file,targetId){const l=await registry(file);const source=l.filter(v=>norm(v.path)===norm(mainPath));const targets=l.filter(v=>v.id===targetId);if(source.length!==1||targets.length!==1)throw Error('Нужно однозначно определить основное хранилище и целевое хранилище. Не найдено или несколько совпадений.');const a=source[0],b=targets[0];if(a.open!==true)throw Error('Obsidian не подтверждает, что основное открыто');const sr=await fs.realpath(a.path),tr=await fs.realpath(b.path);if(nested(sr,tr)||nested(tr,sr))throw Error('Хранилища совпадают или вложены');if((await fs.lstat(b.path)).isSymbolicLink())throw Error('целевое хранилище является символической ссылкой');if(b.open!==true&&b.open!==false&&b.open!==undefined)throw Error('Состояние целевое хранилище неизвестно');return {source:a,target:b,sourceRoot:sr,targetRoot:tr,open:b.open===true}}
function same(a,b){return a.source.id===b.source.id&&a.target.id===b.target.id&&norm(a.sourceRoot)===norm(b.sourceRoot)&&norm(a.targetRoot)===norm(b.targetRoot)}
function samePlan(a,b){return a.createAttachmentDir===b.createAttachmentDir&&a.changes.length===b.changes.length&&a.changes.every((x,i)=>x.path===b.changes[i].path&&core.byteEqual(x.before,b.changes[i].before)&&core.byteEqual(x.after,b.changes[i].after))&&JSON.stringify(a.blockers)===JSON.stringify(b.blockers)&&JSON.stringify(a.notes)===JSON.stringify(b.notes)}
const SELF="yule-vault-inherit";
const preserveOnly=new Set(["yule-auth","yule-podkleyka","writer-stats","novel-word-count"]);
const modesFor=id=>id.toLowerCase()===SELF?["skip"]:core.allowed.includes(id)?["managed","code","skip"]:preserveOnly.has(id.toLowerCase())&&id!=="yule-auth"||core.allowed.includes(id.toLowerCase())?["code","skip"]:["full","code","skip"];
const labelMode={managed:"По согласованному правилу",full:"Код и настройки",code:"Только код",skip:"Не переносить"};
function pluginChoices(saved,stored,srcEnabled,dstEnabled){
 const out=Object.create(null);
 const previous=saved?.plugins??core.allowed.filter(id=>!core.initiallyOff.has(id)&&srcEnabled.includes(id)&&dstEnabled.includes(id));
 for(const id of previous)if(core.idOk(id)&&id!==SELF)out[id]=core.allowed.includes(id)?"managed":"code";
 // Preserve the explicitly approved setting, unless a newer choice overrides it.
 if(saved?.plugins?.includes("substitutions"))out.substitutions="managed";
 for(const [id,mode] of Object.entries(stored??{}))if(core.idOk(id)&&modesFor(id).includes(mode))out[id]=mode;
 return out;
}
function inventory(app,srcEnabled,choices){
 const manifests=app.plugins?.manifests??{};
 return [...new Set([...Object.keys(manifests),...srcEnabled,...Object.keys(choices)])].filter(id=>core.idOk(id)&&id!==SELF).map(id=>({
   id,name:typeof manifests[id]?.name==="string"?manifests[id].name:id,
   enabled:srcEnabled.includes(id),mode:choices[id]??"skip",known:Object.prototype.hasOwnProperty.call(choices,id)
 })).sort((a,b)=>a.name.localeCompare(b.name,"ru"));
}
function chooseModes(app,rows,title){
 return new Promise(resolve=>{let settled=false;class M extends Modal{
   onOpen(){
     this.titleEl.setText(title);
     this.contentEl.createEl('p',{text:"Режим сохраняется. Изменить его можно позже. «Не переносить» не удаляет плагин в целевое хранилище. Для неизвестных плагинов «Код и настройки» заменяет data.json копией основного; если там содержатся рабочие данные, выбери только код."});
     const chosen=Object.create(null),filter=this.contentEl.createEl('input',{type:'search',placeholder:'Найти плагин'});
     const list=this.contentEl.createDiv({attr:{style:"max-height:52vh;overflow:auto;padding-right:8px"}});
     const render=()=>{
       list.empty();const q=filter.value.trim().toLowerCase();
       for(const row of rows)if((row.name+" "+row.id).toLowerCase().includes(q)){
         new Setting(list).setName(row.name).setDesc(row.id+(row.enabled?"":" · выключен в основном")+(row.known?"":" · ещё не выбран режим"))
           .addDropdown(d=>{for(const m of modesFor(row.id))d.addOption(m,labelMode[m]);d.setValue(chosen[row.id]??row.mode).onChange(m=>chosen[row.id]=m)});
       }
     };
     filter.oninput=render;render();
     const box=this.contentEl.createDiv({attr:{style:"display:flex;gap:8px;margin-top:12px;justify-content:flex-end"}});
     box.createEl('button',{text:"Сохранить выбор",cls:"mod-cta"}).onclick=()=>{settled=true;resolve(Object.fromEntries(rows.map(row=>[row.id,chosen[row.id]??row.mode])));this.close()};
     box.createEl('button',{text:"Отмена"}).onclick=()=>this.close();
   }
   onClose(){if(!settled)resolve(null);this.contentEl.empty()}
 }new M(app).open()});
}
function confirmText(app,title,body,button){return new Promise(resolve=>{let settled=false;class M extends Modal{onOpen(){this.titleEl.setText(title);this.contentEl.createEl('pre',{text:body,attr:{style:'white-space:pre-wrap;max-height:55vh;overflow:auto'}});const box=this.contentEl.createDiv();const yes=box.createEl('button',{text:button,cls:'mod-cta'});yes.onclick=()=>{settled=true;resolve(true);this.close()};box.createEl('button',{text:'Отмена'}).onclick=()=>this.close()}onClose(){if(!settled)resolve(false);this.contentEl.empty()}}new M(app).open()})}
class Launcher extends Plugin{
 async onload(){this.data=Object.assign({observedOpen:false,observedClosed:false,profile:null,identity:null,targetId:null,policy:{}},await this.loadData()||{});core=__core(this.data.policy);this.busy=false;this.addRibbonIcon('book-open','Открыть целевое хранилище с синхронизацией',()=>this.run());this.addCommand({id:'sync-open',name:'Открыть целевое хранилище с синхронизацией',callback:()=>this.run()});this.addSettingTab(new Settings(this.app,this));if(this.data.legacyShortcutPending&&this.data.profile)this.app.workspace.onLayoutReady(async()=>{if(await this.desktopShortcut()){this.data.legacyShortcutPending=false;await this.saveData(this.data)}})}
 base(){const a=this.app.vault.adapter;if(typeof a.getBasePath!=='function')throw Error('Нужен локальный Obsidian');return a.getBasePath()}
 pair(){return resolvePair(this.base(),undefined,this.data.targetId)}
 identity(x){return [x.source.id,x.target.id,norm(x.sourceRoot),norm(x.targetRoot)].join('|')}
 async calibrate(expect){try{let x=await this.pair(),id=this.identity(x);if(x.open!==expect)throw Error('Состояние не совпало: Obsidian сообщает, что целевое хранилище '+(x.open?'открыто':'закрыто')+'. Автоматический запуск пока недоступен.');if(this.data.identity!==id){this.data={...this.data,identity:id,observedOpen:false,observedClosed:false,profile:null,pluginModes:null}}this.data[expect?'observedOpen':'observedClosed']=true;await this.saveData(this.data);new Notice('Подтверждено: целевое хранилище '+(expect?'открыто':'закрыто'),5000)}catch(e){new Notice(e.message,8000)}}
 async selectTarget(){
  if(this.busy)return;
  try{
    const options=(await registry()).filter(v=>norm(v.path)!==norm(this.base()));
    if(!options.length)throw Error('Сначала зарегистрируй другое хранилище в Obsidian');
    const chosen=await new Promise(resolve=>{let settled=false;class M extends Modal{
      onOpen(){this.titleEl.setText('Целевое хранилище');for(const opt of options)new Setting(this.contentEl).setName(p.basename(opt.path)).setDesc(opt.path).addButton(b=>b.setButtonText('Выбрать').onClick(()=>{settled=true;resolve(opt.id);this.close()}))}
      onClose(){if(!settled)resolve(null);this.contentEl.empty()}
    }new M(this.app).open()});
    if(chosen&&chosen!==this.data.targetId){this.data={...this.data,targetId:chosen,identity:null,profile:null,pluginModes:null,observedOpen:false,observedClosed:false};await this.saveData(this.data);new Notice('Выбрано целевое хранилище. Проверь открытое и закрытое состояние.')}
  }catch(e){new Notice(e.message,8000)}
 }
 async configurePlugins(){
  if(this.busy){new Notice('Синхронизация уже выполняется');return}
  this.busy=true;
  try{
    const pair=await this.pair(),s=await new Dir(pair.sourceRoot).getDirectoryHandle('.obsidian'),t=await new Dir(pair.targetRoot).getDirectoryHandle('.obsidian');
    const src=await core.readJson(s,'community-plugins.json'),dst=await core.readJson(t,'community-plugins.json');
    if(!Array.isArray(src)||!Array.isArray(dst))throw Error('Не распознан список плагинов');
    const choices=pluginChoices(this.data.profile,this.data.pluginModes,src,dst);
    const result=await chooseModes(this.app,inventory(this.app,src,choices),"Переносимые плагины");
    if(result){this.data.pluginModes={...choices,...result};await this.saveData(this.data);new Notice('Режимы сохранены. Применятся при следующем запуске целевое хранилище.')}
  }catch(e){new Notice(e.message,8000)}finally{this.busy=false}
 }
 async run(){if(this.busy){new Notice('Синхронизация уже выполняется');return}this.busy=true;try{const pair=await this.pair();if(this.data.identity!==this.identity(pair)||!this.data.observedOpen||!this.data.observedClosed)throw Error('Один раз проверь открытое и закрытое целевое хранилище в настройках Yule Vault Inherit.');if(pair.open){new Notice('Целевое хранилище уже открыто: синхронизация не выполнялась.');await openVault(pair.target.id);return}
  const guard=async()=>{let x=await this.pair();if(!same(pair,x)||x.open)throw Error('Целевое хранилище открылось или изменило расположение. Запись остановлена.')};
  const source=new Dir(pair.sourceRoot),target=new Dir(pair.targetRoot,[],guard),s=await source.getDirectoryHandle('.obsidian'),t=await target.getDirectoryHandle('.obsidian');
  const srcEnabled=await core.readJson(s,'community-plugins.json'),dstEnabled=await core.readJson(t,'community-plugins.json');
  if(!Array.isArray(srcEnabled)||!Array.isArray(dstEnabled))throw Error('Не распознан список плагинов');
  let choices=pluginChoices(this.data.profile,this.data.pluginModes,srcEnabled,dstEnabled);
  const pending=inventory(this.app,srcEnabled,choices).filter(x=>x.enabled&&!x.known);
  if(pending.length){
    const result=await chooseModes(this.app,pending,"Новые или ещё не выбранные плагины");
    if(!result)return;
    choices={...choices,...result};
    this.data.pluginModes=choices;await this.saveData(this.data);
  }
  const opts={...profileFor(this.data.profile,srcEnabled,dstEnabled,choices),...this.data.general};
  const plan=await core.planSync(s,t,opts,null,target,source);const warnings=plan.notes.filter(x=>/не трогаю|неполные данные|не распознан|не найден исходный шаблон|возможная отсутствующая зависимость|не удалось проверить зависимость|версия назначения новее|неполный или неподтверждённый код|неожиданный формат|новая версия:/i.test(x));if(opts.plugins.includes('substitutions')&&opts.pluginModes.substitutions==='managed'&&srcEnabled.includes('substitutions')&&!plan.notes.some(n=>n==='substitutions: правила автозамены из основного хранилища'))warnings.push('Substitutions: правила не перенесены. '+plan.notes.filter(n=>n.startsWith('substitutions:')).join('\n'));if(plan.blockers.length||warnings.length)throw Error([...new Set([...plan.blockers,...warnings])].join('\n'));
  if(!this.data.profile){const accepted=await confirmText(this.app,'Профиль автоматической синхронизации','Проверка перед первым запуском. Оформление отдельно. Горячие клавиши точно из основного. Только перечисленные плагины:\n'+opts.plugins.join('\n')+'\n\nИзменения:\n'+plan.changes.map(x=>x.path).join('\n')+'\n'+plan.notes.join('\n'),'Утвердить профиль и открыть');if(!accepted)return;this.data.profile=opts;await this.saveData(this.data)}
  await guard();
  const second=await core.planSync(s,t,opts,null,target,source);if(!samePlan(plan,second))throw Error('Настройки изменились во время проверки. Повтори запуск.');
  await guard();const backup=await core.applyPlan(t,second,target);await guard();
  this.data.profile=opts;this.data.pluginModes=choices;await this.saveData(this.data);
  const stale=second.notes.filter(n=>n.includes(': устаревшая ссылка, файл отсутствует в обоих хранилищах: '));
   if(stale.length){new Notice('Синхронизация завершена. Исправь устаревшие ссылки в основном хранилище:\n'+stale.join('\n'),12000);console.warn('Yule Vault Inherit: stale source references',stale)}
   else new Notice(backup?'Настройки целевого хранилища обновлены. Копия: '+backup:'Настройки целевого хранилища актуальны.',4000);
  await openVault(pair.target.id);
 }catch(e){console.error('Yule Vault Inherit',e);new Notice('Целевое хранилище не открыто автоматически: '+e.message,10000)}finally{this.busy=false}}
 async desktopShortcut(){try{const x=await this.pair(),list=await fs.readFile(p.join(x.sourceRoot,'.obsidian','community-plugins.json'),'utf8');if(!JSON.parse(list).includes('obsidian-advanced-uri'))throw Error('Для ярлыка нужен включённый Advanced URI. Кнопка в основном хранилище работает без него.');if(!this.data.profile)throw Error('Сначала проверь и утверди профиль');const {stdout}=await exec('powershell.exe',['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); [Environment]::GetFolderPath([Environment+SpecialFolder]::DesktopDirectory)'],{windowsHide:true});const desktop=stdout.trim();if(!desktop||!(await fs.stat(desktop)).isDirectory())throw Error('Рабочий стол не найден');const shortcutName=this.data.shortcutName??(p.basename(x.target.path)+' (с синхронизацией).url');if(p.basename(shortcutName)!==shortcutName||!shortcutName.endsWith('.url'))throw Error('Недопустимое имя ярлыка');const file=p.join(desktop,shortcutName);const url='obsidian://adv-uri?vault='+encodeURIComponent(p.basename(x.source.path))+'&commandid='+encodeURIComponent('yule-vault-inherit:sync-open');const content='[InternetShortcut]\r\nURL='+url+'\r\n';try{await fs.writeFile(file,content,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;
 const prev=await fs.readFile(file,'utf8');if(prev!==content){
   const oldId=this.data.legacyShortcutCommand;
   const prior='[InternetShortcut]\r\nURL=obsidian://adv-uri?vault='+encodeURIComponent(p.basename(x.source.path))+'&commandid='+encodeURIComponent(oldId??'')+'\r\n';
   if(!oldId||prev!==prior)throw Error('Ярлык уже существует; не заменяю');
   const tmp=file+'.inherit.tmp';await fs.writeFile(tmp,content,{flag:'wx'});
   try{if(await fs.readFile(file,'utf8')!==prev)throw Error('Ярлык изменился; не заменяю');await fs.rename(tmp,file)}finally{await fs.unlink(tmp).catch(()=>{})}
 }}new Notice('Ярлык создан или обновлён на рабочем столе',5000);return true}catch(e){new Notice(e.message,8000);return false}}
}
function profileFor(saved,srcEnabled,dstEnabled,choices=pluginChoices(saved,null,srcEnabled,dstEnabled)){
 const opts=saved||{app:false,appearance:false,hotkeys:true,attachments:false,skipMissing:false};
 const plugins=Object.keys(choices).filter(id=>id!==SELF&&core.idOk(id)&&srcEnabled.includes(id)&&modesFor(id).includes(choices[id])&&choices[id]!=="skip").sort();
 // Note Toolbar discovers dependencies before Templater settings are prepared.
 if(plugins.includes("note-toolbar")&&plugins.includes("templater-obsidian")){plugins.splice(plugins.indexOf("note-toolbar"),1);plugins.unshift("note-toolbar")}
 return {...opts,plugins,pluginModes:choices};
}
class Settings extends PluginSettingTab{constructor(app,plugin){super(app,plugin);this.plugin=plugin}display(){let c=this.containerEl;c.empty();c.createEl('h2',{text:'Запуск целевое хранилище'});c.createEl('p',{text:'Один раз, сначала с открытым, затем с закрытым целевое хранилище, проверь состояние. Основное оставь открытым. Настройки рукописи и оформление не переносятся.'});new Setting(c).setName('Целевое хранилище').setDesc(this.plugin.data.targetId?'Выбрано':'Не выбрано').addButton(b=>b.setButtonText('Выбрать').onClick(async()=>{await this.plugin.selectTarget();this.display()}));new Setting(c).setName('целевое хранилище открыто'+(this.plugin.data.observedOpen?' ✓':'')).addButton(b=>b.setButtonText('Проверить').onClick(async()=>{await this.plugin.calibrate(true);this.display()}));new Setting(c).setName('целевое хранилище закрыто'+(this.plugin.data.observedClosed?' ✓':'')).addButton(b=>b.setButtonText('Проверить').onClick(async()=>{await this.plugin.calibrate(false);this.display()}));new Setting(c).setName('Открыть целевое хранилище').setDesc(this.plugin.data.profile?'Сохранённый профиль':'Первый запуск покажет профиль').addButton(b=>b.setButtonText('Запустить').onClick(()=>this.plugin.run()));for(const [key,label,def] of [['hotkeys','Горячие клавиши',true],['app','Настройки редактора',false],['appearance','Оформление',false],['attachments','Каталог новых вложений',false]]){
 new Setting(c).setName(label).addToggle(t=>t.setValue(this.plugin.data.profile?.[key]??this.plugin.data.general?.[key]??def).onChange(async value=>{if(this.plugin.busy)return;this.plugin.data.general={...this.plugin.data.general,[key]:value};if(this.plugin.data.profile)this.plugin.data.profile={...this.plugin.data.profile,[key]:value};await this.plugin.saveData(this.plugin.data)}))
 }new Setting(c).setName('Переносимые плагины').setDesc('Все установленные, включая пропущенные. Выбор сохраняется; удаление плагинов не выполняется.').addButton(b=>b.setButtonText('Настроить').onClick(()=>this.plugin.configurePlugins()));for(const [key,label,def] of [['templateRoot','Каталог шаблонов','Templates'],['scriptRoot','Каталог сценариев','Scripts'],['attachmentRoot','Каталог вложений','Attachments']]){
 new Setting(c).setName(label).setDesc('Относительный путь в каждом хранилище').addText(t=>t.setValue(this.plugin.data.policy[key]??def).onChange(async v=>{if(this.plugin.busy)return;v=v.trim().replace(/\\/g,'/');if(!v||!v.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!x.startsWith('.')&&!/[<>:"|?*]/.test(x)))return;this.plugin.data.policy={...this.plugin.data.policy,[key]:v};core=__core(this.plugin.data.policy);await this.plugin.saveData(this.plugin.data)}))
 }new Setting(c).setName('Ярлык на рабочем столе').addButton(b=>b.setButtonText('Создать').onClick(()=>this.plugin.desktopShortcut()));}}
module.exports=Launcher;module.exports._test={registry,resolvePair,same,samePlan,profileFor,core,makeCore:__core,configurePolicy:p=>{core=__core(p)},pluginChoices,inventory,modesFor,chooseModes};
