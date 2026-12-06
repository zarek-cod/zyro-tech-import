import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as tcpServer } from 'node:net';
import { cpSync, existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { demoState, demoEnv, demoCredentials, seedDemo } from './demo.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const local = join(root,'.local');
const api = join(root,'apps','api');
const state = join(local,'state');
const credentials = join(local,'ACCESO-ADMIN-LOCAL.txt');
const localVars = join(local,'worker.env');
const lock = join(local,'services.lock');
const controlFile = join(local,'services.json');
const windows = process.platform === 'win32';
const services = [
  {name:'API',port:8787,path:'/api/v1/health',app:'api',bin:'wrangler/bin/wrangler.js'},
  {name:'Tienda',port:4321,path:'/',app:'storefront',bin:'astro/bin/astro.mjs'},
  {name:'Administrador',port:5173,path:'/',app:'admin',bin:'vite/bin/vite.js'},
  {name:'ZYRO UI LAB',port:4322,path:'/',app:'lab',bin:'vite/bin/vite.js'},
];
const url = service => 'http://127.0.0.1:' + service.port + service.path;
const resolveBin = (bin, app) => {
  const scoped = join(root,'apps',app,'node_modules',bin);
  return existsSync(scoped) ? scoped : join(root,'node_modules',bin);
};
const environment = {...process.env,WRANGLER_SEND_METRICS:'false',ASTRO_TELEMETRY_DISABLED:'1'};
const sqlQuote = value => "'" + value.replaceAll("'","''") + "'";

function protect(path, directory = false) {
  if (!windows) return;
  const identity = spawnSync('whoami.exe',['/user','/fo','csv','/nh'],{encoding:'utf8',windowsHide:true});
  const sid = identity.stdout?.match(/S-1-[\d-]+/)?.[0];
  if (identity.status !== 0 || !sid) throw new Error('No se pudo identificar el usuario de Windows para proteger los archivos locales.');
  const permission = '*' + sid + ':' + (directory ? '(OI)(CI)F' : 'F');
  const result = spawnSync('icacls.exe',[path,'/inheritance:r','/grant:r',permission],{windowsHide:true,stdio:'ignore'});
  if (result.status !== 0) throw new Error('No se pudieron restringir los permisos de ' + path);
}
function ensureLocal() {
  if (!existsSync(local)) {mkdirSync(local,{mode:0o700});protect(local,true);}
  if (!existsSync(localVars)) {
    const fd = openSync(localVars,'wx',0o600);
    try {
      protect(localVars);
      writeFileSync(fd,'APP_ENV=development\nWA_MODE=mock\nAUTH_TOTP_KEY=' + randomBytes(32).toString('hex') + '\n','utf8');
    } finally {closeSync(fd);}
  }
}
function requirements() {
  const [major,minor,patch] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && (minor < 23 || (minor === 23 && patch < 4)))) throw new Error('Instala Node.js 22.23.4 o posterior.');
  const absent = services.filter(service => !existsSync(resolveBin(service.bin,service.app)));
  if (absent.length) throw new Error('Faltan dependencias. Ejecuta npm install en la raíz.');
}
function wrangler(args, quiet = false) {
  const command = spawnSync(process.execPath,[resolveBin(services[0].bin,'api'),...args],{
    cwd:api,env:environment,encoding:'utf8',windowsHide:true,stdio:quiet ? 'pipe' : 'inherit',
  });
  if (command.status !== 0) throw new Error(quiet ? 'Wrangler no pudo completar la operación local.' : 'Wrangler terminó con código ' + command.status);
  return command.stdout;
}
export function migrate(persist = state) {
  wrangler(['d1','migrations','apply','DB','--local','--persist-to',persist]);
}
export function execute(persist, sql) {
  const output = wrangler(['d1','execute','DB','--local','--persist-to',persist,'--json','--command',sql],true);
  return JSON.parse(output)[0].results;
}
export function bootstrap({persist = state, reset = false, file = credentials, username = 'administrador', role = 'owner', email = null, password} = {}) {
  const users = execute(persist,'SELECT id FROM users WHERE username=' + sqlQuote(username));
  if (!reset && users.length) {
    console.log('La cuenta local ya existe. Consulta el archivo de acceso existente o usa admin:reset-password.');
    return;
  }
  if (reset && !users.length) throw new Error('La cuenta local no existe. Ejecuta npm run admin:create.');
  if (!reset && file && existsSync(file)) throw new Error('Ya existe un archivo de acceso. Conserva el archivo antes de inicializar una base diferente.');
  const temporary = password ?? randomBytes(30).toString('base64url');
  const salt = randomBytes(16).toString('hex');
  const hash = 'pbkdf2-sha256$600000$' + salt + '$' + pbkdf2Sync(temporary,Buffer.from(salt,'hex'),600_000,32,'sha256').toString('hex');
  const userId = users[0]?.id ?? randomUUID();
  const sql = reset
    ? "UPDATE users SET password_hash=" + sqlQuote(hash) + ",must_change=1,auth_version=auth_version+1,totp=NULL,totp_pending=NULL,totp_until=NULL,totp_step=-1 WHERE id=" + sqlQuote(userId) + ";\n"
      + "INSERT INTO audit(actor,event,created) VALUES (" + sqlQuote(userId) + ",'password.reset_local'," + Date.now() + ");"
    : "INSERT INTO users(id,username,email,password_hash,role) VALUES (" + [userId,username].map(sqlQuote).join(',') + ',' + (email ? sqlQuote(email) : 'NULL') + ',' + sqlQuote(hash) + ',' + sqlQuote(role) + ");";
  const temporaryFile = file ? file + '.' + randomUUID() + '.tmp' : undefined;
  if (temporaryFile) {
    const handle = openSync(temporaryFile,'wx',0o600);
    try {
      protect(temporaryFile);
      const date = new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeStyle:'short',timeZone:'America/Lima'}).format(new Date());
      writeFileSync(handle,['ZYRO TECH IMPORT — ACCESO ADMINISTRATIVO','','Entorno: Desarrollo local','URL: http://127.0.0.1:5173/',
        'Usuario: ' + username,'Contraseña temporal: ' + temporary,'Fecha de creación: ' + date + ' (America/Lima)','Cambio obligatorio: Sí',''].join('\r\n'),'utf8');
    } finally {closeSync(handle);}
  }
  const sqlFile = join(local,'bootstrap-' + randomUUID() + '.sql');
  let committed = false;
  try {
    writeFileSync(sqlFile,sql,{flag:'wx',mode:0o600});
    wrangler(['d1','execute','DB','--local','--persist-to',persist,'--file',sqlFile],true);
    committed = true;
    if (temporaryFile) renameSync(temporaryFile,file);
  } catch (error) {
    if (committed && temporaryFile) throw new Error('La cuenta se actualizó. El acceso está en el archivo restringido ' + temporaryFile + '.');
    throw error;
  } finally {
    if (existsSync(sqlFile)) unlinkSync(sqlFile);
    if (!committed && temporaryFile && existsSync(temporaryFile)) unlinkSync(temporaryFile);
  }
  if (file) console.log('Credenciales temporales guardadas en ' + file + '.');
}
function backup() {
  if (existsSync(lock)) throw new Error('Detén el supervisor con npm run stop antes de respaldar.');
  if (!existsSync(state)) throw new Error('Inicializa la base con npm run setup antes de respaldar.');
  const folder = join(local,'respaldo-' + new Date().toISOString().replace(/[:.]/g,'-'));
  mkdirSync(folder,{mode:0o700});
  const snapshot = join(folder,'.wrangler','state');
  cpSync(state,snapshot,{recursive:true,force:false,errorOnExist:true});
  const config = join(folder,'backup.jsonc');
  const { name, compatibility_date, d1_databases } = JSON.parse(readFileSync(join(api,'wrangler.jsonc'),'utf8'));
  writeFileSync(config,JSON.stringify({name,compatibility_date,d1_databases}),{mode:0o600});
  wrangler(['d1','export','DB','--local','--config',config,'--output',join(folder,'database.sql')]);
  console.log('Copia de D1 y R2 en ' + snapshot + ' y exportación SQL en ' + join(folder,'database.sql') + '.');
}
function portFree(port) {
  return new Promise(resolve => {
    const server = tcpServer();
    server.once('error',() => resolve(false));
    server.listen(port,'127.0.0.1',() => server.close(() => resolve(true)));
  });
}
export function startChild(service, {preview = false, persist = state, workerEnv = localVars, quiet = false, apiTarget} = {}) {
  const args = service.app === 'api'
    ? ['dev','--ip','127.0.0.1','--port',String(service.port),'--env-file',workerEnv,'--persist-to',persist,'--test-scheduled']
    : [preview ? 'preview' : 'dev','--port',String(service.port),'--host','127.0.0.1'];
  return spawn(process.execPath,[resolveBin(service.bin,service.app),...args],{
    cwd:join(root,'apps',service.app),env:apiTarget ? {...environment,ZYRO_API_TARGET:apiTarget} : environment,stdio:quiet ? 'ignore' : 'inherit',windowsHide:true,
  });
}
export function stopChild(child) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (windows) spawnSync('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
  else child.kill('SIGTERM');
}
async function ready(service) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {if ((await fetch(url(service),{signal:AbortSignal.timeout(1000)})).ok) return;}
    catch { /* The child might still be starting. */ }
    await wait(500);
  }
  throw new Error(service.name + ' no respondió en ' + url(service));
}
async function start(selection, preview = false, demo = false) {
  let fd;
  try {fd = openSync(lock,'wx',0o600);}
  catch {
    const pid = Number(readFileSync(lock,'utf8'));
    if (pid > 0) {
      try {process.kill(pid,0);}
      catch(error) {
        if (error.code === 'ESRCH') {unlinkSync(lock);return start(selection,preview,demo);}
        throw error;
      }
    }
    throw new Error('El supervisor ya está en ejecución. Consulta npm run doctor o npm run stop.');
  }
  writeFileSync(fd,String(process.pid));closeSync(fd);
  const children = [];
  const token = randomBytes(32).toString('hex');
  const control = createServer((req,res) => {
    if (req.method !== 'POST' || req.url !== '/stop' || req.headers.authorization !== 'Bearer ' + token) {
      res.writeHead(404).end();return;
    }
    res.writeHead(200).end('Deteniendo ZYRO',() => shutdown(0));
  });
  let stopping = false;
  let ticker;
  function shutdown(code) {
    if (stopping) return;
    stopping = true;
    clearInterval(ticker);
    for (const child of children) stopChild(child);
    control.close();
    for (const path of [controlFile,lock]) if (existsSync(path)) unlinkSync(path);
    process.exitCode = code;
  }
  process.once('SIGINT',() => shutdown(0));
  process.once('SIGTERM',() => shutdown(0));
  try {
    const free = await Promise.all(selection.map(service => portFree(service.port)));
    const blocked = selection.filter((_,index) => !free[index]);
    if (blocked.length) throw new Error('Puertos ocupados: ' + blocked.map(service => service.port).join(', ') + '.');
    migrate(demo ? demoState : state);
    await new Promise((resolve,reject) => control.once('error',reject).listen(0,'127.0.0.1',resolve));
    writeFileSync(controlFile,JSON.stringify({port:control.address().port,token}),{mode:0o600});
    selection.forEach(service => {
      const child = startChild(service,{preview,persist:demo ? demoState : state,workerEnv:demo ? demoEnv : localVars});
      children.push(child);
      child.once('exit',code => {
        if (!stopping) {
          console.error(service.name + ' terminó con código ' + code + '.');
          shutdown(1);
        }
      });
      child.once('error',error => {console.error(error.message);shutdown(1);});
    });
    await Promise.all(selection.map(ready));
    console.log('\n' + selection.map(service => service.name + ' · ' + url(service)).join('\n') + '\nCtrl+C o npm run stop para detener ZYRO.');
    if (selection.includes(services[0])) ticker = setInterval(() => {
      fetch('http://127.0.0.1:8787/__scheduled?cron=*+*+*+*+*',{signal:AbortSignal.timeout(15_000)}).catch(() => {});
    },60_000);
  } catch(error) {console.error(error.message);shutdown(1);}
}
async function stop() {
  if (!existsSync(controlFile)) {console.log('No hay un supervisor local activo.');return;}
  const {port,token} = JSON.parse(readFileSync(controlFile,'utf8'));
  const result = await fetch('http://127.0.0.1:' + port + '/stop',{method:'POST',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(5000)});
  if (!result.ok) throw new Error('No se pudo contactar al supervisor. Usa Ctrl+C en la terminal que inició el entorno.');
  console.log(await result.text());
  for (let attempt=0;attempt<40 && existsSync(lock);attempt++) await wait(125);
  if (existsSync(lock)) throw new Error('El supervisor todavía está cerrando los servicios.');
}
async function doctor() {
  console.log('Node ' + process.version + '\nProyecto ' + root);
  for (const service of services) {
    const free = await portFree(service.port);
    let status = free ? 'puerto libre' : 'puerto ocupado';
    if (!free) {
      try {if ((await fetch(url(service),{signal:AbortSignal.timeout(2000)})).ok) status = 'responde por HTTP';} catch { /* Keep the port result. */ }
    }
    console.log(service.name + ' · ' + url(service) + ' · ' + status);
  }
  console.log('Acceso temporal local · ' + (existsSync(credentials) ? credentials : 'archivo aún no creado'));
  if (existsSync(demoCredentials)) console.log('Acceso temporal DEMO · '+demoCredentials);
}
async function main() {
  requirements();ensureLocal();
  switch (process.argv[2]) {
    case 'doctor': await doctor();break;
    case 'stop': await stop();break;
    case 'migrate': migrate();break;
    case 'setup': migrate();bootstrap();await doctor();break;
    case 'create': migrate();bootstrap();break;
    case 'reset': migrate();bootstrap({reset:true});break;
    case 'backup': backup();break;
    case 'api': await start([services[0]]);break;
    case 'start': await start(services);break;
    case 'demo':
      await seedDemo({migrate,bootstrap,protect});
      await start(services,false,true);
      break;
    case 'seed-demo': await seedDemo({migrate,bootstrap,protect});break;
    case 'reset-demo': await seedDemo({migrate,bootstrap,protect,reset:true});break;
    case 'preview': await start(services,true);break;
    default: throw new Error('Comando local desconocido.');
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {console.error(error.message);process.exitCode = 1;});
}
export { services, ready, local, ensureLocal };
