import { access,readdir,readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "cheerio";
export type LinkFinding={file:string;target:string};
async function htmlFiles(root:string,dir=root):Promise<string[]>{const entries=await readdir(dir,{withFileTypes:true});return(await Promise.all(entries.map(async e=>{const p=path.join(dir,e.name);return e.isDirectory()?htmlFiles(root,p):e.isFile()&&e.name.endsWith(".html")?[p]:[]}))).flat()}
async function exists(file:string){try{await access(file);return true}catch{return false}}
export async function scanInternalLinks(root:string):Promise<LinkFinding[]>{const findings:LinkFinding[]=[];for(const file of await htmlFiles(root)){const $=load(await readFile(file,"utf8"));for(const element of $("a[href]").toArray()){const href=$(element).attr("href")||"";if(!href||href.startsWith("#")||/^(?:https?:|mailto:|tel:)/i.test(href))continue;const pathname=href.split(/[?#]/)[0];if(!pathname)continue;const relative=pathname.startsWith("/")?pathname.slice(1):path.join(path.dirname(path.relative(root,file)),pathname);const candidates=path.extname(relative)?[path.join(root,relative)]:[path.join(root,relative,"index.html"),path.join(root,`${relative}.html`)];if(!(await Promise.all(candidates.map(exists))).some(Boolean))findings.push({file:path.relative(root,file).split(path.sep).join("/"),target:href})}}return findings.sort((a,b)=>a.file.localeCompare(b.file)||a.target.localeCompare(b.target))}
async function main(){const root=process.argv[2];if(!root)throw new Error("Usage: check-internal-links <root>");const findings=await scanInternalLinks(root);if(findings.length){for(const f of findings)console.error(`${f.file}: broken link ${f.target}`);process.exitCode=1}else console.log("Internal link scan passed.")}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{console.error(e);process.exitCode=1});
