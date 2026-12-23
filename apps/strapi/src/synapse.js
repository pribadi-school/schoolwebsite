'use strict';
// "Sign in with Synapse" for the staff dashboard (OpenID Connect, authorisation-code flow with PKCE).
// Synapse only says WHO the person is. They get in only if an active dashboard user already has that
// e-mail address, with whatever role that user has here; nothing is created automatically.
// Off unless SYNAPSE_ISSUER, SYNAPSE_CLIENT_ID and SYNAPSE_CLIENT_SECRET are all set in .env.
const crypto = require('node:crypto');
const path = require('node:path');

const COOKIE = 'synapse_flow';
const random = () => crypto.randomBytes(32).toString('base64url');
const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

module.exports = function synapse({ strapi, env = process.env, sessionAuth }) {
  const issuer = String(env.SYNAPSE_ISSUER || '').replace(/\/+$/, '');
  const clientId = env.SYNAPSE_CLIENT_ID, secret = env.SYNAPSE_CLIENT_SECRET;
  if (!issuer || !clientId || !secret) return null;
  const home = String(strapi.config.get('server.url') || '').replace(/\/+$/, '');
  const redirectUri = `${home}/synapse/callback`;
  // The same helpers the dashboard's own password sign-in uses to start a session.
  const session = sessionAuth || require(path.join(__dirname, '..', 'node_modules/@strapi/admin/dist/server/shared/utils/session-auth.js'));
  const mac = text => crypto.createHmac('sha256', secret).update(text).digest('base64url');

  async function request(url, options) {
    const r = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`Synapse answered ${r.status} for ${new URL(url).pathname}`);
    return r.json();
  }

  async function verifiedEmail(code, { nonce, verifier }) {
    const tokens = await request(`${issuer}/oauth/token`, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: clientId, client_secret: secret, code_verifier: verifier }),
    });
    const [head, body, signature] = String(tokens.id_token || '').split('.');
    const { alg, kid } = decode(head);
    const jwk = (await request(`${issuer}/oauth/jwks`)).keys.find(k => k.kid === kid);
    if (alg !== 'RS256' || !jwk || !crypto.verify('RSA-SHA256', Buffer.from(`${head}.${body}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature || '', 'base64url'))) throw new Error('Bad token signature');
    const c = decode(body);
    if (c.iss !== issuer || c.aud !== clientId || !(c.exp > Date.now() / 1000) || c.nonce !== nonce || c.email_verified !== true || !c.email) throw new Error('Token is not meant for this sign-in');
    return String(c.email).toLowerCase();
  }

  const refuse = (ctx, status, message) => {
    ctx.status = status;
    ctx.type = 'text/plain; charset=utf-8';
    ctx.body = `${message}\n\nYou can still sign in with your password: ${home}/admin/`;
  };
  const flowCookie = ctx => ({ httpOnly: true, sameSite: 'lax', secure: ctx.request.secure, path: '/', overwrite: true });

  function start(ctx) {
    const flow = { state: random(), nonce: random(), verifier: random(), until: Date.now() + 600000 };
    const data = Buffer.from(JSON.stringify(flow)).toString('base64url');
    ctx.cookies.set(COOKIE, `${data}.${mac(data)}`, { ...flowCookie(ctx), maxAge: 600000 });
    const u = new URL(`${issuer}/oauth/authorize`);
    u.search = new URLSearchParams({
      response_type: 'code', client_id: clientId, redirect_uri: redirectUri, scope: 'openid email profile',
      state: flow.state, nonce: flow.nonce, code_challenge: crypto.createHash('sha256').update(flow.verifier).digest('base64url'), code_challenge_method: 'S256',
    });
    ctx.redirect(u.href);
  }

  function readFlow(ctx) {
    const [data, sign] = String(ctx.cookies.get(COOKIE) || '').split('.');
    if (!data || !sign || sign.length !== mac(data).length || !crypto.timingSafeEqual(Buffer.from(sign), Buffer.from(mac(data)))) return null;
    const flow = decode(data);
    return flow.until > Date.now() ? flow : null;
  }

  async function finish(ctx) {
    const flow = readFlow(ctx);
    ctx.cookies.set(COOKIE, null, flowCookie(ctx));
    if (ctx.query.error) return refuse(ctx, 403, 'Synapse did not allow this sign-in.');
    if (!flow || ctx.query.state !== flow.state || !ctx.query.code) return refuse(ctx, 400, 'This sign-in expired. Open the app from Synapse again.');
    let email;
    try {
      email = await verifiedEmail(String(ctx.query.code), flow);
    } catch (error) {
      strapi.log.warn(`Synapse sign-in failed: ${error.message}`);
      return refuse(ctx, 502, 'Sign-in through Synapse did not work. Please try again.');
    }
    const user = await strapi.db.query('admin::user').findOne({ where: { email }, populate: ['roles'] });
    if (!user || user.isActive !== true || user.blocked) return refuse(ctx, 403, `${email} has no active account on this dashboard. Ask a dashboard administrator to add it.`);

    const manager = strapi.sessionManager('admin');
    const { token: refreshToken, absoluteExpiresAt } = await manager.generateRefreshToken(String(user.id), session.generateDeviceId(), {
      type: 'session', metadata: session.buildSessionMetadataFromContext(ctx),
    });
    ctx.cookies.set(session.REFRESH_COOKIE_NAME, refreshToken, session.buildCookieOptionsWithExpiry('session', absoluteExpiresAt, ctx.request.secure));
    const access = await manager.generateAccessToken(refreshToken);
    if (access.error) return refuse(ctx, 500, 'The dashboard could not start your session.');
    // The dashboard reads this one in the browser, as it does after Strapi's own single sign-on.
    ctx.cookies.set(session.getAccessCookieName(), access.token, {
      httpOnly: false, secure: ctx.request.secure, overwrite: true, domain: session.getAccessCookieDomain(), path: session.getAccessCookiePath(),
    });
    strapi.eventHub.emit('admin.auth.success', { user: { id: user.id, email: user.email }, provider: 'synapse' });
    // A token left from an earlier visit would win over the new one, so clear it before opening the dashboard.
    const nonce = random();
    ctx.set('Content-Security-Policy', `default-src 'none'; script-src 'nonce-${nonce}'`);
    ctx.set('Cache-Control', 'no-store');
    ctx.type = 'text/html; charset=utf-8';
    ctx.body = `<!doctype html><meta charset="utf-8"><title>Signing in…</title><p>Signing in…</p><script nonce="${nonce}">localStorage.removeItem('jwtToken');location.replace(${JSON.stringify(`${home}/admin/`).replace(/</g, '\\u003c')})</script>`;
  }

  return async (ctx, next) => {
    if (ctx.method === 'GET' && ctx.path === '/synapse/login') return start(ctx);
    if (ctx.method === 'GET' && ctx.path === '/synapse/callback') return finish(ctx);
    return next();
  };
};
