// dsh-call-panel · 宿主半边
// 一件事：给 agent 一个 call_user 工具；给界面一条 /available 配置与能力；
// /pending、/ack、/audio、/open 都只读或只做白名单动作。除 context-compressed 的
// 诊断日志（$DSH_HOME/dsh-call-panel/context-compressed.log）外不写任何文件。
//
// 配置来自 cordis.patch.yml 的 config；缺省是“公开安全”：
// 没有本机入口、没有声音目录、没有工作区兜底。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const ROUTE_PREFIX = '/call-panel';
const MAX_PENDING = 20;

function appendContextLog(payload) {
  try {
    const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
    const dir = path.join(home, 'dsh-call-panel');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(
      path.join(dir, 'context-compressed.log'),
      `${JSON.stringify({
        time: new Date().toISOString(),
        sessionId: payload.sessionId,
        fromPct: payload.fromPct,
        toPct: payload.toPct,
        eventId: payload.eventId,
      })}\n`,
      'utf8',
    );
  } catch {
    // 日志失败不阻断事件
  }
}

const DEFAULTS = Object.freeze({
  partners: [],
  openable: {},
  openableLabel: '',
  soundCandidates: [],
  workspaceFallback: '',
  workspaceMarker: '',
  allowCustomAudio: false,
  restLeaseMs: 100000,
});

/** 只认显式打开的开关；类型不对就当没配（公开安全）。 */
function normalizeConfig(raw) {
  const source = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) };
  const partners = Array.isArray(source.partners)
    ? source.partners
        .filter((item) => item && typeof item.name === 'string' && item.name.trim())
        .map((item) => ({
          name: item.name.trim(),
          color: typeof item.color === 'string' && item.color.trim() ? item.color.trim() : '#7f8a99',
        }))
    : [];
  const openable =
    source.openable && typeof source.openable === 'object' && !Array.isArray(source.openable)
      ? source.openable
      : {};
  const soundCandidates = Array.isArray(source.soundCandidates)
    ? source.soundCandidates.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const candidates = source.restLeaseMs;
  const restLeaseMs =
    Number.isFinite(candidates) && candidates > 0
      ? Math.min(600000, Math.max(1000, Math.round(candidates)))
      : 100000;
  return {
    partners,
    openable,
    openableLabel:
      typeof source.openableLabel === 'string' ? source.openableLabel.trim() : '',
    soundCandidates,
    workspaceFallback:
      typeof source.workspaceFallback === 'string' ? source.workspaceFallback.trim() : '',
    workspaceMarker:
      typeof source.workspaceMarker === 'string' ? source.workspaceMarker.trim() : '',
    allowCustomAudio: source.allowCustomAudio === true,
    restLeaseMs,
  };
}

function sendJson(response, code, value) {
  const body = JSON.stringify(value);
  response.statusCode = code;
  response.setHeader('content-type', 'application/json; charset=utf-8');
  response.setHeader('cache-control', 'no-store');
  response.end(body);
}

function sameOrigin(request) {
  const origin = request.headers.origin;
  if (typeof origin !== 'string' || origin === '') return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let data = '';
    request.on('data', (chunk) => {
      data += chunk;
      if (data.length > 65536) {
        reject(new Error('body too large'));
        request.destroy();
      }
    });
    request.on('end', () => resolve(data));
    request.on('error', reject);
  });
}

/** DSH 的 Connection 服务；老版本没有就返回 null，路由照旧。 */
function connectionOf(ctx) {
  try {
    if (typeof ctx.get === 'function') {
      const service = ctx.get('connection');
      if (service) return service;
    }
    return Reflect.get(ctx, 'connection') ?? null;
  } catch {
    return null;
  }
}

/** dsh-context 装没装：true / false / null（暂时没法确认）。 */
async function hasDshContext(ctx) {
  try {
    const loader =
      (typeof ctx.get === 'function' ? ctx.get('loader') : null) ??
      Reflect.get(ctx, 'loader');
    if (loader && typeof loader.entries === 'function') {
      const entries = [...loader.entries()];
      const found = entries.some((entry) => {
        const name = entry?.options?.name ?? entry?.moduleName;
        return (
          name === 'dsh-context' &&
          entry?.options?.disabled !== true &&
          entry?.fiber?.state === 2
        );
      });
      if (found) return true;
    }
  } catch {
    // loader 不可用，改用 Plugin Manager
  }

  try {
    const manager = typeof ctx.get === 'function' ? ctx.get('pluginManager') : null;
    if (!manager || typeof manager.listPlugins !== 'function') return null;
    const rows = await manager.listPlugins();
    if (!Array.isArray(rows)) return null;
    const matches = rows.filter((row) => row?.moduleName === 'dsh-context');
    if (matches.length === 0) return false;
    return matches.some(
      (row) => row.enabled === true && row.fiberPhase === 'active',
    )
      ? true
      : null;
  } catch {
    return null;
  }
}

/** 工作区只认配置里的 marker；没有 marker 就不猜。 */
function looksRight(dir, marker) {  if (!marker) return false;
  try {
    return fs.existsSync(path.join(dir, marker));
  } catch {
    return false;
  }
}

function findWorkspaceRoot(config) {
  if (!config.workspaceMarker) return null;
  const seeds = [process.env.DSH_WORKSPACE, process.cwd(), config.workspaceFallback].filter(Boolean);
  for (const seed of seeds) {
    let dir = path.resolve(seed);
    for (let depth = 0; depth < 6; depth += 1) {
      if (looksRight(dir, config.workspaceMarker)) return dir;
      const parent = path.dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
  }
  return null;
}

/** 必须真的在 root 底下；同前缀的兄弟目录不算。 */
function insideRoot(root, absolute) {
  const relative = path.relative(root, absolute);
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
}

const AUDIO_TYPES = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
};

let seq = 0;
/** 还没被确认的呼叫。进程内内存，重启就清空——这是叫人的，不是存档。 */
const pending = [];

export function apply(ctx, config) {
  const settings = normalizeConfig(config);
  const activeRestEvents = new Map();
  const contextCompressedEvents = new Map();

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() =>
      webCtx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: async (request, response) => {
          const method = request.method ?? 'GET';

          // 先过 DSH 的 Host/Origin/浏览器认证；不能只靠端口在 loopback。
          const connection = connectionOf(ctx);
          if (connection && typeof connection.requestRejection === 'function') {
            let rejection;
            try {
              rejection = connection.requestRejection(request);
            } catch {
              rejection = 403;
            }
            if (rejection !== undefined && rejection !== null) {
              response.statusCode = rejection;
              response.end();
              return;
            }
          }

          let url;
          try {
            url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
          } catch {
            sendJson(response, 400, { error: 'bad url' });
            return;
          }
          const routePath = url.pathname;

          if (routePath === `${ROUTE_PREFIX}/pending` && method === 'GET') {
            sendJson(response, 200, { items: pending.filter((item) => !item.ack) });
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/ack` && method === 'POST') {
            if (!sameOrigin(request)) {
              sendJson(response, 403, { error: 'cross-origin request refused' });
              return;
            }
            let payload;
            try {
              payload = JSON.parse(await readBody(request));
            } catch {
              sendJson(response, 400, { error: 'expected JSON' });
              return;
            }
            const id = payload && payload.id;
            const item = pending.find((entry) => entry.id === id);
            if (item) item.ack = true;
            sendJson(response, 200, { ok: true });
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/rest-alert` && method === 'POST') {
            if (!sameOrigin(request)) {
              sendJson(response, 403, { error: 'cross-origin request refused' });
              return;
            }
            let payload;
            try {
              payload = JSON.parse(await readBody(request));
            } catch {
              sendJson(response, 400, { error: 'expected JSON' });
              return;
            }
            const sessionId = typeof payload?.sessionId === 'string'
              ? payload.sessionId.trim()
              : '';
            if (!/^session-[A-Za-z0-9_-]+$/.test(sessionId)) {
              sendJson(response, 400, { error: 'bad session id' });
              return;
            }
            const alertId = typeof payload?.alertId === 'string'
              ? payload.alertId.trim().slice(0, 120)
              : '';
            const existing = activeRestEvents.get(sessionId);
            if (existing && Date.now() - existing.at < settings.restLeaseMs) {
              sendJson(response, 200, {
                ok: true,
                eventId: existing.eventId,
                duplicate: true,
              });
              return;
            }
            if (existing) activeRestEvents.delete(sessionId);
            const eventId = `rest-${randomUUID()}`;
            activeRestEvents.set(sessionId, { eventId, at: Date.now() });
            try {
              const bus = ctx.root && typeof ctx.root.emit === 'function' ? ctx.root : ctx;
              bus.emit('call-panel/rest-alert', {
                sessionId,
                eventId,
                ...(alertId ? { alertId } : {}),
              });
            } catch {
              // 没有监听器或监听器抛错都不影响休息弹窗
            }
            sendJson(response, 200, { ok: true, eventId });
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/rest-alert/done` && method === 'POST') {
            if (!sameOrigin(request)) {
              sendJson(response, 403, { error: 'cross-origin request refused' });
              return;
            }
            let payload;
            try {
              payload = JSON.parse(await readBody(request));
            } catch {
              sendJson(response, 400, { error: 'expected JSON' });
              return;
            }
            const sessionId = typeof payload?.sessionId === 'string'
              ? payload.sessionId.trim()
              : '';
            if (!/^session-[A-Za-z0-9_-]+$/.test(sessionId)) {
              sendJson(response, 400, { error: 'bad session id' });
              return;
            }
            activeRestEvents.delete(sessionId);
            sendJson(response, 200, { ok: true });
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/context-compressed` && method === 'POST') {
            if (!sameOrigin(request)) {
              sendJson(response, 403, { error: 'cross-origin request refused' });
              return;
            }
            let payload;
            try {
              payload = JSON.parse(await readBody(request));
            } catch {
              sendJson(response, 400, { error: 'expected JSON' });
              return;
            }
            const sessionId = typeof payload?.sessionId === 'string'
              ? payload.sessionId.trim()
              : '';
            if (!/^session-[A-Za-z0-9_-]+$/.test(sessionId)) {
              sendJson(response, 400, { error: 'bad session id' });
              return;
            }
            const eventId = typeof payload?.eventId === 'string'
              ? payload.eventId.trim().slice(0, 120)
              : `context-${randomUUID()}`;
            const now = Date.now();
            const last = contextCompressedEvents.get(sessionId);
            if (last && now - last.at < 1500) {
              sendJson(response, 200, { ok: true, eventId: last.eventId, duplicate: true });
              return;
            }
            contextCompressedEvents.set(sessionId, { eventId, at: now });
            appendContextLog({
              sessionId,
              eventId,
              fromPct: Number(payload?.fromPct),
              toPct: Number(payload?.toPct),
            });
            try {
              const bus = ctx.root && typeof ctx.root.emit === 'function' ? ctx.root : ctx;
              bus.emit('liangdeng/context-compressed', {
                sessionId,
                eventId,
                fromPct: Number(payload?.fromPct),
                toPct: Number(payload?.toPct),
              });
            } catch {
              // 没有监听器或监听器抛错都不阻断会话
            }
            sendJson(response, 200, { ok: true, eventId });
            return;
          }

          // 能力与配置：两版都有。没打开的能力就返回空，不 404。
          if (routePath === `${ROUTE_PREFIX}/available` && method === 'GET') {
            const needsRoot =
              Boolean(settings.openable.liuyanben) ||
              settings.soundCandidates.length > 0 ||
              settings.allowCustomAudio;
            const root = needsRoot ? findWorkspaceRoot(settings) : null;

            let liuyanben = false;
            if (root && typeof settings.openable.liuyanben === 'string') {
              const absolute = path.resolve(root, settings.openable.liuyanben);
              liuyanben = insideRoot(root, absolute) && fs.existsSync(absolute);
            }

            let sound = '';
            if (root) {
              for (const candidate of settings.soundCandidates) {
                const absolute = path.resolve(root, candidate);
                if (insideRoot(root, absolute) && fs.existsSync(absolute)) {
                  sound = candidate.replace(/\\/g, '/');
                  break;
                }
              }
            }

            sendJson(response, 200, {
              liuyanben,
              sound,
              partners: settings.partners,
              customAudio: settings.allowCustomAudio,
              openableLabel: settings.openableLabel,
              restAvailable: await hasDshContext(ctx),
            });
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/audio` && method === 'GET') {
            if (!settings.allowCustomAudio) {
              sendJson(response, 404, { error: 'custom audio disabled' });
              return;
            }
            const root = findWorkspaceRoot(settings);
            if (!root) {
              sendJson(response, 404, { error: 'workspace not found' });
              return;
            }
            const relative = url.searchParams.get('path') ?? '';
            const extension = path.extname(relative).toLowerCase();
            if (!relative || path.isAbsolute(relative) || !AUDIO_TYPES[extension]) {
              sendJson(response, 404, { error: 'no such audio' });
              return;
            }
            const absolute = path.resolve(root, relative);
            if (!insideRoot(root, absolute) || !fs.existsSync(absolute)) {
              sendJson(response, 404, { error: 'no such audio' });
              return;
            }
            try {
              const data = fs.readFileSync(absolute);
              response.statusCode = 200;
              response.setHeader('content-type', AUDIO_TYPES[extension]);
              response.setHeader('content-length', String(data.length));
              response.setHeader('cache-control', 'no-store');
              response.end(data);
            } catch (error) {
              sendJson(response, 500, { error: String((error && error.message) || error) });
            }
            return;
          }

          if (routePath === `${ROUTE_PREFIX}/open` && method === 'GET') {
            if (!sameOrigin(request)) {
              sendJson(response, 403, { error: 'cross-origin request refused' });
              return;
            }
            const key = url.searchParams.get('key') ?? '';
            const relative = typeof settings.openable[key] === 'string' ? settings.openable[key] : '';
            if (!relative) {
              sendJson(response, 404, { error: 'not openable' });
              return;
            }
            const root = findWorkspaceRoot(settings);
            if (!root) {
              sendJson(response, 404, { error: 'workspace not found' });
              return;
            }
            const absolute = path.resolve(root, relative);
            if (!insideRoot(root, absolute) || !fs.existsSync(absolute)) {
              sendJson(response, 404, { error: 'missing' });
              return;
            }
            if (process.platform !== 'win32') {
              sendJson(response, 501, { error: 'open is windows-only' });
              return;
            }
            try {
              spawn('explorer.exe', [absolute], { detached: true, stdio: 'ignore' }).unref();
              sendJson(response, 200, { ok: true });
            } catch (error) {
              sendJson(response, 500, { error: String((error && error.message) || error) });
            }
            return;
          }

          sendJson(response, 404, { error: 'no such route' });
        },
      }),
    );
  });

  ctx.inject(['tools'], (toolCtx) => {
    toolCtx.effect(() =>
      toolCtx.tools.register({
        name: 'call_user',
        description:
          '给主人弹一个屏幕中间的窗口：一句话摘要，带【确认】和【跳转】。用在“弄好了叫我”这类约定上——任务收尾时调用，主人不管在哪个会话都能看见。title 和 body 要用人话：说清“什么好了”，不要放文件路径、sha、参数名或英文关键词列表；主人是普通人类，不是工程师。',
        parameters: {
          type: 'object',
          additionalProperties: false,
          required: ['from', 'title'],
          properties: {
            from: { type: 'string', description: '谁在叫：伙伴名或角色名' },
            title: { type: 'string', description: '一句话摘要，显示成大标题' },
            body: { type: 'string', description: '可选：第二行细节' },
            session: {
              type: 'string',
              description:
                '可选：真实 session-... id。不填或填 cs_ 别名时，默认用调用者自己的真实会话（所以弹窗会有【跳转】）；要跳别人请填真实 id',
            },
          },
        },
        output: {
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['ok', 'id'],
            properties: { ok: { type: 'boolean' }, id: { type: 'string' } },
          },
          render: (args, value) => [
            { type: 'text', text: `已经在主人屏幕上弹了一个窗口（${value.id}）。` },
          ],
        },
        async execute(args, exec) {
          const from = String(args.from ?? '').trim() || '伙伴';
          const title = String(args.title ?? '').trim() || '有事找你';
          const body = String(args.body ?? '').trim();
          const requested = String(args.session ?? '').trim();
          const callerId =
            exec && exec.agent && typeof exec.agent.id === 'string' ? exec.agent.id : '';
          // 只认真实 session-...；不填或填了别名时，默认跳回调用者自己的会话。
          const session = requested.startsWith('session-') ? requested : callerId;
          if (pending.length >= MAX_PENDING) {
            pending.splice(0, pending.length - MAX_PENDING + 1);
          }
          const id = `call_${Date.now().toString(36)}_${++seq}`;
          pending.push({ id, from, title, body, session, at: Date.now(), ack: false });
          return { ok: true, id };
        },
      }),
    );
  });
}
