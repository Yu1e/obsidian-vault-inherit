const fs=require('node:fs/promises'),p=require('node:path'),os=require('node:os'),a=require('node:assert/strict'),Module=require('node:module');
const old=Module._load;Module._load=function(id,...args){if(id==='obsidian')return {Plugin:class{},PluginSettingTab:class{},Setting:class{},Notice:class{},Modal:class{}};return old.call(this,id,...args)};
const {makeCore,resolvePair,profileFor,pluginChoices,modesFor}=require('./main')._test;
class Dir{
 constructor(root,guard=null){this.root=root;this.guard=guard}
 async getDirectoryHandle(n,{create=false}={}){const t=p.join(this.root,n);try{const d=await fs.lstat(t);if(!d.isDirectory()||d.isSymbolicLink())throw Error('not a safe directory')}catch(e){if(e.code!=='ENOENT')throw e;if(!create)throw Object.assign(Error('missing'),{name:'NotFoundError'});await this.guard?.();await fs.mkdir(t)}return new Dir(t,this.guard)}
 async getFileHandle(n,{create=false}={}){const t=p.join(this.root,n);try{const d=await fs.lstat(t);if(!d.isFile()||d.isSymbolicLink())throw Error('not a safe file')}catch(e){if(e.code!=='ENOENT')throw e;if(!create)throw Object.assign(Error('missing'),{name:'NotFoundError'})}
 const g=this.guard;return {async getFile(){const b=await fs.readFile(t);return{size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}},async createWritable(){return{async write(b){await g?.();await fs.writeFile(t,b)},async close(){},async abort(){}}}}}
 async *entries(){for(const x of await fs.readdir(this.root,{withFileTypes:true}))yield[x.name,{kind:x.isDirectory()?'directory':x.isFile()?'file':'link'}]}
 async removeEntry(n){await this.guard?.();await fs.unlink(p.join(this.root,n))}
}
(async()=>{let tmp=await fs.mkdtemp(p.join(os.tmpdir(),'inherit-test-'));try{
const src=p.join(tmp,'Source'),dst=p.join(tmp,'Destination'),sr=p.join(src,'.obsidian'),tr=p.join(dst,'.obsidian'),reg=p.join(tmp,'registry.json'),core=makeCore();
const write=async(f,v)=>{await fs.mkdir(p.dirname(f),{recursive:true});await fs.writeFile(f,v)},set=(f,v)=>write(f,JSON.stringify(v)),read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
await set(reg,{vaults:{source:{path:src,open:true},destination:{path:dst,open:false}}});
const ids=['example-full','example-code','example-skipped','note-toolbar','templater-obsidian','yule-auth'];await set(p.join(sr,'community-plugins.json'),ids);await set(p.join(tr,'community-plugins.json'),['example-code','example-skipped']);
let pair=await resolvePair(src,reg,'destination');a.equal(pair.open,false);a.equal(pair.target.id,'destination');await a.rejects(()=>resolvePair(src,reg,'source'));
const plug=(base,id,file)=>p.join(base,'plugins',id,file);
async function plugin(base,id,data){await set(plug(base,id,'manifest.json'),{id,version:'1.0.0'});await write(plug(base,id,'main.js'),'code');await set(plug(base,id,'data.json'),data)}
for(const id of ids.slice(0,3))await plugin(sr,id,{source:id});await plugin(tr,'example-code',{keep:'local'});await plugin(tr,'example-skipped',{keep:'untouched'});
await plugin(sr,'note-toolbar',{toolbars:[{items:[{linkAttr:{commandId:'templater-obsidian:insert-Templates/letter.md'}},{scriptConfig:{sourceFile:'Scripts/button.js'}},{linkAttr:{commandId:'templater-obsidian:insert-Templates/deleted-template.md'}}]}]});
await plugin(sr,'templater-obsidian',{templates_folder:'Templates',user_scripts_folder:'Scripts',enabled_templates_hotkeys:['Templates/letter.md'],startup_templates:['do not copy']});
await write(p.join(src,'Templates/letter.md'),'<% tp.user.helper() %>');await write(p.join(src,'Scripts/button.js'),'script');await write(p.join(src,'Scripts/helper.js'),'helper');
await write(p.join(dst,'note.md'),'local manuscript');
await write(plug(sr,'example-full','styles.css'),'canonical CSS');
await write(plug(sr,'example-full','styles (2).css'),'conflict CSS');
await plugin(sr,'yule-auth',{selfBgColors:['#e8faf3'],pasteDialogEnabled:false});
await plugin(tr,'yule-auth',{selfBgColors:['#000000'],pasteDialogEnabled:true});
await set(plug(sr,'yule-auth','authorship-db.json'),{'source-note.md':{noteClass:'ai'}});
await set(plug(tr,'yule-auth','authorship-db.json'),{'local-note.md':{noteClass:'self'}});
await write(plug(sr,'yule-auth','db/source.json'),'source database old format');
await write(plug(tr,'yule-auth','db/destination.json'),'destination database old format');
a.deepEqual(modesFor('yule-auth'),['full','code','skip']);
a.deepEqual(modesFor('writer-stats'),['code','skip']);
a.deepEqual(modesFor('novel-word-count'),['code','skip']);
const initial=pluginChoices(null,null,ids,[]);a.equal(Object.keys(initial).length,0);
const modes={'example-full':'full','example-code':'code','example-skipped':'skip','note-toolbar':'managed','templater-obsidian':'managed','yule-auth':'full'},opts=profileFor(null,ids,[],modes);
let permit=true;
const source=new Dir(src),target=new Dir(dst,async()=>{if(!permit)throw Error('closed-state guard')}),s=await source.getDirectoryHandle('.obsidian'),t=await target.getDirectoryHandle('.obsidian');
let plan=await core.planSync(s,t,opts,null,target,source);a.equal(plan.blockers.length,0);a(plan.notes.some(x=>x.includes('устаревшая ссылка')&&x.includes('Templates/deleted-template.md')));a(!plan.notes.some(x=>x.includes('не найден исходный шаблон')));a(plan.notes.some(x=>x.includes('styles (2).css')&&x.includes('пропущены')));a(!plan.changes.some(x=>x.path.includes('styles (2).css')));a(!plan.changes.some(x=>x.path==='plugins/example-code/data.json'||x.path.includes('example-skipped')));
permit=false;await a.rejects(()=>core.applyPlan(t,plan,target),/closed-state guard/);permit=true;await core.applyPlan(t,plan,target);
a.deepEqual(await read(plug(tr,'example-full','data.json')),{source:'example-full'});a.equal(await fs.readFile(plug(tr,'example-full','styles.css'),'utf8'),'canonical CSS');await a.rejects(()=>fs.access(plug(tr,'example-full','styles (2).css')));a.deepEqual(await read(plug(tr,'example-code','data.json')),{keep:'local'});a.deepEqual(await read(plug(tr,'example-skipped','data.json')),{keep:'untouched'});
a.equal(await fs.readFile(p.join(dst,'Scripts/helper.js'),'utf8'),'helper');a.equal(await fs.readFile(p.join(dst,'note.md'),'utf8'),'local manuscript');a.deepEqual((await read(plug(tr,'templater-obsidian','data.json'))).enabled_templates_hotkeys,['Templates/letter.md']);a.deepEqual((await read(plug(tr,'templater-obsidian','data.json'))).startup_templates,[]);
a.deepEqual(await read(plug(tr,'yule-auth','data.json')),{selfBgColors:['#e8faf3'],pasteDialogEnabled:false});
a.deepEqual(await read(plug(tr,'yule-auth','authorship-db.json')),{'local-note.md':{noteClass:'self'}});
a.equal(await fs.readFile(plug(tr,'yule-auth','db/destination.json'),'utf8'),'destination database old format');
await a.rejects(()=>fs.access(plug(tr,'yule-auth','db/source.json')));
a(!plan.changes.some(x=>x.path.includes('authorship-db.json')||x.path.includes('/db/')));
a.equal((await core.planSync(s,t,opts,null,target,source)).changes.length,0);
console.log('PASS generic vault selection, transfer modes, dependency copying, preservation of local data, open-state guard and idempotence.');
}finally{await fs.rm(tmp,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exit(1)});
