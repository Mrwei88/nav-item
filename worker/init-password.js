import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import crypto from 'node:crypto';

function pbkdf2Hash(password){
  const iterations = 120000;
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return `pbkdf2$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function main(){
  const rl = createInterface({ input, output });
  const password = await rl.question('Set admin password: ');
  await rl.close();

  if(!password || password.length < 6){
    console.error('Password too short (>=6).');
    process.exit(1);
  }
  const stored = pbkdf2Hash(password);
  console.log('Generated hash:', stored);

  // 使用 wrangler kv:key put
  // 注意：脚本只是生成 hash；写入由你执行命令完成（README 里会给）
}

main().catch(e=>{console.error(e); process.exit(1);});
