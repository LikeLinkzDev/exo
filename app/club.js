// The website's Discord check. Discord signs the person in on its own page and says whether they're in the Exo server.
// discord.html hands the answer back to this page. The sign-in itself is used for that one question and never stored.
window.exoDiscord = (() => {
  const conf = {"invite":"https://discord.gg/SQXPpFvcFn","serverId":"1588411685742575659","clientId":"1588412417132466309"}, KEY = 'exo-member', DAYS = 30, back = new URL('discord.html', document.baseURI).href;
  const ready = /^\d{17,20}$/.test(conf.serverId) && /^\d{17,20}$/.test(conf.clientId) && !!conf.invite, fail = (code, message) => ({ error: { code, message } });
  let trying = null;
  const pass = () => { try { const p = JSON.parse(localStorage.getItem(KEY)); return p && p.server === conf.serverId && p.until > Date.now() && /^\d{17,20}$/.test(p.id) ? p : null; } catch { return null; } };
  const status = async () => { const p = ready && pass(); return { ready, joined: !!p, name: p ? p.name : '', id: p ? p.id : '', user: p ? p.user : '' }; };
  function signIn() {
    if (trying) trying();
    const state = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
    const opened = window.open('https://discord.com/oauth2/authorize?' + new URLSearchParams({ response_type: 'token', client_id: conf.clientId, scope: 'guilds.members.read', redirect_uri: back, state }), 'exo-discord', 'width=520,height=760');
    if (!opened) return Promise.resolve(fail('popup', 'Your browser blocked the Discord window. Allow pop-ups for this site, then try again.'));
    return new Promise(resolve => {
      const line = new BroadcastChannel('exo-discord'), timer = setTimeout(() => done(fail('slow', 'Discord sign-in took too long. Try again.')), 300000);
      const done = r => { clearTimeout(timer); line.close(); trying = null; resolve(r); };
      trying = () => done(fail('replaced', ''));
      line.onmessage = e => { const q = new URLSearchParams(String(e.data)); if (q.get('state') !== state) return; done(q.get('access_token') ? { token: q.get('access_token') } : fail('cancelled', 'Discord sign-in was cancelled.')); };
    });
  }
  async function check() {
    if (!ready) return status();
    const r = await signIn(); if (r.error) return r;
    let who, found;
    try { who = await fetch(`https://discord.com/api/users/@me/guilds/${conf.serverId}/member`, { headers: { authorization: 'Bearer ' + r.token } }); found = who.ok ? await who.json() : null; }
    catch { return fail('offline', 'Exo couldn\'t reach Discord. Check your internet connection.'); }
    fetch('https://discord.com/api/oauth2/token/revoke', { method: 'POST', body: new URLSearchParams({ client_id: conf.clientId, token: r.token }) }).catch(() => {});
    if (who.status === 404) return fail('out', 'That Discord account isn\'t in the Exo server yet. Join first, then check again.');
    if (!found) return fail('down', 'Discord couldn\'t answer just now. Try again in a minute.');
    if (found.pending) return fail('pending', 'Finish the welcome steps in the Exo server, then check again.');
    const p = { server: conf.serverId, until: Date.now() + DAYS * 864e5, id: String(found.user?.id || ''), user: String(found.user?.username || '').slice(0, 40), name: String(found.nick || found.user?.global_name || found.user?.username || '').slice(0, 40) };
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
    return status();
  }
  return { status, check, join: async () => { if (ready) window.open(conf.invite, '_blank', 'noopener'); } };
})();
