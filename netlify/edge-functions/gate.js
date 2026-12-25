// Password gate: visitors see "Redesign in progress" until they enter the password.
// The password is NOT in this file (the repo is public). It lives in Netlify:
//   Project configuration > Environment variables > SITE_PASSWORD
// Changing it there (and redeploying) signs everyone out.
// To take the gate down, delete this file.

const COOKIE = "portfolio_access";
const DAYS = 14;

async function sign(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function locked(message = "") {
  return new Response(page(message), {
    status: 401,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}

export default async function gate(request) {
  const password = Netlify.env.get("SITE_PASSWORD");
  const url = new URL(request.url);

  // No password set up yet: stay locked rather than letting everyone in.
  if (!password) return locked(request.method === "POST" ? "Passwords aren't set up yet. Please email me instead." : "");

  const token = await sign(password, "portfolio-access");

  if (request.method === "POST") {
    let typed = "";
    try { typed = String((await request.formData()).get("password") || "").trim(); } catch { /* not a form */ }
    if ((await sign(typed || " ", "portfolio-access")) === token) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: url.origin + url.pathname,
          "Set-Cookie": `${COOKIE}=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`,
          "Cache-Control": "no-store",
        },
      });
    }
    await new Promise((r) => setTimeout(r, 800)); // slows down guessing
    return locked("That password didn't work. Check it and try again.");
  }

  const cookies = (request.headers.get("cookie") || "").split(/;\s*/);
  if (cookies.includes(`${COOKIE}=${token}`)) return; // signed in: show the real site
  return locked();
}

// Everything is locked except the logo (used on this page) and the Ball project.
export const config = { path: "/*", excludedPath: ["/logo.png", "/logo-small.png", "/ball", "/ball/*"] };

// The page a locked-out visitor sees. The Ball toy (/ball/?embed, left unlocked above) fills the whole page
// as its background: no box around it, one steady wine colour with slow lava-lamp light drifting over it.
// On top sit only the logo, two lines of text and the password field. The toy is told where that content
// begins, so the ball's invisible floor is just above it.
const page = (message) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#33131D">
<title>Eeza Sheren: redesign in progress</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Space+Grotesk:wght@500&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; }
  :root { --edge: 28px; --error: #FFD0C9; }
  html { background: #33131D; }
  body {
    min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; justify-content: space-between;
    padding: max(var(--edge), env(safe-area-inset-top)) max(var(--edge), env(safe-area-inset-right)) max(var(--edge), env(safe-area-inset-bottom)) max(var(--edge), env(safe-area-inset-left));
    font: 15px/1.5 Inter, system-ui, sans-serif; color: #fff; -webkit-font-smoothing: antialiased;
  }
  /* The toy is the page's background. Empty parts of the page let the mouse or a finger through to it. */
  #toy { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 0; }
  .logo, .login { position: relative; z-index: 1; }
  .logo { align-self: flex-start; height: 28px; width: auto; display: block; filter: brightness(0) invert(1); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }

  .login { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px 40px; padding-top: 18px; }
  h1 { font: 500 clamp(24px, 2.3vw, 30px)/1.1 "Space Grotesk", sans-serif; letter-spacing: -.035em; margin-bottom: 6px; }
  .login p { color: rgba(255,255,255,.8); }
  a { color: #fff; font-weight: 500; text-underline-offset: 3px; }

  /* Password: one glass pill holding the box and the Enter button */
  form { flex: none; width: min(100%, 290px); }
  .field {
    display: flex; align-items: center; gap: 6px; height: 44px; padding: 0 4px 0 18px; border-radius: 100px;
    background: rgba(255,255,255,.10); border: 1px solid rgba(255,255,255,.24);
    -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);
    transition: border-color .2s, background .2s;
  }
  .field:hover { background: rgba(255,255,255,.14); }
  .field:focus-within { border-color: rgba(255,255,255,.85); background: rgba(255,255,255,.14); }
  .field.bad { border-color: var(--error); }
  input { flex: 1; min-width: 0; height: 100%; padding: 0; font: inherit; font-size: 16px; color: #fff; background: none; border: 0; outline: none; }
  input::placeholder { color: rgba(255,255,255,.7); opacity: 1; font-size: 14px; }
  button {
    flex: none; height: 34px; padding: 0 16px; font: 500 13px Inter, sans-serif; color: #17171b; white-space: nowrap;
    border-radius: 100px; background: #fff; border: 0; cursor: pointer; transition: background .2s, transform .2s;
  }
  button:hover { background: rgba(255,255,255,.86); }
  button:active { transform: translateY(1px); }
  button:focus-visible, a:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
  .msg { margin: 8px 0 0 18px; font-size: 13px; color: var(--error); }
  .msg:empty { display: none; }

  /* Phones and narrow windows: the text, then the field, stacked at the bottom; the rest is play area */
  @media (max-width: 720px) {
    :root { --edge: 20px; }
    .logo { height: 24px; }
    .login { flex-direction: column; align-items: stretch; }
    h1 { font-size: 24px; }
    form { width: 100%; }
    .field { height: 48px; }
    button { height: 38px; }
  }
</style>
</head>
<body>
  <iframe id="toy" src="/ball/?embed" title="A ball of words to drag, throw and bounce" allow="autoplay"></iframe>
  <img class="logo" src="/logo.png" alt="Eeza Sheren">
  <main class="login" id="login">
    <div>
      <h1>Redesign in progress.</h1>
      <p><a href="mailto:eezasheren@gmail.com">Email me</a> or find me on <a href="https://www.linkedin.com/in/eeza">LinkedIn</a> if you need access.</p>
    </div>
    <form method="post">
      <label class="sr" for="pw">Password</label>
      <div class="field${message ? " bad" : ""}">
        <input id="pw" name="password" type="password" placeholder="Password" autocomplete="current-password" required aria-describedby="msg"${message ? ' aria-invalid="true" autofocus' : ""}>
        <button type="submit">Enter</button>
      </div>
      <p class="msg" id="msg" role="alert">${message}</p>
    </form>
  </main>
  <script>
  /* Tell the toy where this page's own content begins (its invisible floor), and take on its colour. */
  (function () {
    var toy = document.getElementById('toy'), login = document.getElementById('login'), meta = document.querySelector('meta[name=theme-color]');
    function tell() {
      var gap = Math.max(0, Math.round(window.innerHeight - login.getBoundingClientRect().top + 4));
      try { toy.contentWindow.postMessage({ type: 'ball:inset', bottom: gap }, location.origin); } catch (err) {}
    }
    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'ball:ready') tell();
      if (e.data.type === 'ball:bg' && /^#[0-9a-fA-F]{6}$/.test(e.data.color)) {
        document.documentElement.style.background = e.data.color;
        if (meta) meta.content = e.data.color;
      }
    });
    toy.addEventListener('load', tell);
    window.addEventListener('resize', tell);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(tell);
    tell();
  })();
  </script>
</body>
</html>`;
