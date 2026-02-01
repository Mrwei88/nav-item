export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    // 路由：/api/*
    if (url.pathname.startsWith('/api/')) {
      return handleApi(req, env);
    }

    // 其它静态资源让 Pages 处理（在 Pages 里会走 _worker.js 更优，但这里先用 Worker 代理模式）
    return new Response('Not Found', { status: 404 });
  }
};

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers }
  });
}

function getCookie(req, name){
  const c = req.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}

function setCookie(name, value, opts={}){
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if(opts.maxAge!=null) parts.push(`Max-Age=${opts.maxAge}`);
  parts.push('Path=/');
  parts.push('HttpOnly');
  parts.push('SameSite=Lax');
  // 如果你绑定自定义域并启用 https，建议打开 Secure
  if(opts.secure) parts.push('Secure');
  return parts.join('; ');
}

async function authed(req, env){
  const sid = getCookie(req, 'sid');
  if(!sid) return false;
  const v = await env.NAV_KV.get(`sid:${sid}`);
  return v === '1';
}

async function handleApi(req, env){
  const url = new URL(req.url);

  // 登录
  if(url.pathname === '/api/login' && req.method === 'POST'){
    const { password } = await req.json().catch(()=>({}));
    const hash = await env.NAV_KV.get('password_hash');
    if(!hash) return json({error:'not_initialized'}, 400);
    const ok = await verifyPassword(password||'', hash);
    if(!ok) return json({error:'bad_password'}, 401);

    const sid = crypto.randomUUID();
    await env.NAV_KV.put(`sid:${sid}`, '1', { expirationTtl: 60*60*24*7 }); // 7 天
    return json({ok:true}, 200, { 'set-cookie': setCookie('sid', sid, { secure: true }) });
  }

  // 退出
  if(url.pathname === '/api/logout' && req.method === 'POST'){
    const sid = getCookie(req, 'sid');
    if(sid) await env.NAV_KV.delete(`sid:${sid}`);
    return json({ok:true}, 200, { 'set-cookie': setCookie('sid', '', { maxAge: 0, secure: true }) });
  }

  // 需要鉴权的接口
  const needAuth = [
    '/api/items',
    '/api/update-icons'
  ].includes(url.pathname);

  if(needAuth && !(await authed(req, env))){
    return json({error:'unauthorized'}, 401);
  }

  // 读 items
  if(url.pathname === '/api/items' && req.method === 'GET'){
    const raw = await env.NAV_KV.get('items_json');
    if(raw) return json(JSON.parse(raw));
    // fallback: 若没初始化 KV，可返回空数组
    return json([]);
  }

  // 写 items
  if(url.pathname === '/api/items' && req.method === 'PUT'){
    const data = await req.json();
    if(!Array.isArray(data)) return json({error:'invalid'}, 400);
    await env.NAV_KV.put('items_json', JSON.stringify(data));
    return json({ok:true});
  }

  // 触发图标更新（这里先写个占位：把任务标记一下，后续 GitHub Action/定时触发去跑 get_icons.py）
  if(url.pathname === '/api/update-icons' && req.method === 'POST'){
    await env.NAV_KV.put('icons_update_requested', new Date().toISOString(), { expirationTtl: 3600 });
    return json({ok:true});
  }

  return json({error:'not_found'}, 404);
}

// 使用 PBKDF2 做密码哈希校验
async function verifyPassword(password, stored){
  // stored 格式: pbkdf2$iterations$saltB64$hashB64
  const parts = (stored||'').split('$');
  if(parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  const salt = b64ToBytes(parts[2]);
  const hash = b64ToBytes(parts[3]);

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256
  );
  const derived = new Uint8Array(bits);

  // constant time compare
  if(derived.length !== hash.length) return false;
  let diff = 0;
  for(let i=0;i<derived.length;i++) diff |= (derived[i] ^ hash[i]);
  return diff === 0;
}

function b64ToBytes(b64){
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) out[i] = bin.charCodeAt(i);
  return out;
}
