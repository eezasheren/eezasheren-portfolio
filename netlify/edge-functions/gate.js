// Password gate: visitors see "New site loading" until they enter the password.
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

// The page a locked-out visitor sees. It uses the portfolio's own look (blush background, glass panels,
// Space Grotesk + Inter, slim dark button) and shows the Ball toy in a frame so there is something to play
// with. The toy is the /ball/ page, which is left unlocked above; "?embed" gives it the site's colours.
const page = (message) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#F6EDE9">
<title>Eeza Sheren: new site loading</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; }
  :root {
    --page: #F6EDE9; --ink: #212121; --ink-2: #4A4D55; --ink-3: #5C5F68; --wine: #7A1F2E; --error: #A82E1D;
    --glass: linear-gradient(135deg, rgba(255,255,255,.62), rgba(255,255,255,.30));
    --glass-edge: rgba(255,255,255,.85);
    --gap: 20px; --r: 18px;
  }
  html { background: var(--page); }
  body {
    min-height: 100vh; min-height: 100dvh;
    padding: max(var(--gap), env(safe-area-inset-top)) max(var(--gap), env(safe-area-inset-right)) max(var(--gap), env(safe-area-inset-bottom)) max(var(--gap), env(safe-area-inset-left));
    font: 16px/1.6 Inter, system-ui, sans-serif; color: var(--ink);
    background:
      radial-gradient(60% 50% at -6% -4%, rgba(150,70,45,.34), transparent 70%),
      radial-gradient(48% 44% at 106% 10%, rgba(122,31,46,.28), transparent 70%),
      radial-gradient(60% 56% at -4% 104%, rgba(74,30,58,.36), transparent 70%),
      radial-gradient(44% 40% at 62% 112%, rgba(190,120,90,.24), transparent 70%),
      var(--page);
    background-attachment: fixed;
    -webkit-font-smoothing: antialiased;
    display: grid; gap: var(--gap);
    grid-template-columns: clamp(340px, 34vw, 460px) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    grid-template-areas: "bar play" "intro play" "card play";
  }
  .bar { grid-area: bar; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 8px 12px 0; }
  .bar img { height: 30px; width: auto; display: block; }
  /* Small status pill: glass, with a dot */
  .pill {
    display: inline-flex; align-items: center; gap: 8px; height: 30px; padding: 0 12px; border-radius: 100px;
    font-size: 13px; font-weight: 500; color: var(--ink); white-space: nowrap;
    background: var(--glass); border: 1px solid var(--glass-edge);
    -webkit-backdrop-filter: blur(16px) saturate(150%); backdrop-filter: blur(16px) saturate(150%);
    box-shadow: 0 2px 10px rgba(20,20,40,.06);
  }
  .pill::before { content: ""; width: 7px; height: 7px; border-radius: 50%; background: var(--wine); animation: pulse 2.4s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity: .35; } }

  .intro { grid-area: intro; align-self: end; padding: 0 12px; }
  h1 { font: 500 clamp(36px, 3.7vw, 54px)/1.04 "Space Grotesk", sans-serif; letter-spacing: -.04em; margin-bottom: 16px; }
  .intro p { max-width: 36ch; color: var(--ink-2); }
  a { color: var(--wine); font-weight: 500; text-underline-offset: 3px; }

  /* Password card: glass */
  .card {
    grid-area: card; padding: 22px 22px 14px; border-radius: var(--r);
    background: var(--glass); border: 1px solid var(--glass-edge);
    -webkit-backdrop-filter: blur(24px) saturate(150%); backdrop-filter: blur(24px) saturate(150%);
    box-shadow: 0 0 0 1px rgba(20,20,40,.04), 0 14px 40px rgba(20,20,40,.08), inset 0 1px 0 rgba(255,255,255,.7);
  }
  label { display: block; font-size: 13px; font-weight: 500; color: var(--ink-3); margin-bottom: 8px; }
  .row { display: flex; gap: 8px; }
  input {
    flex: 1; min-width: 0; height: 44px; padding: 0 16px; font: inherit; color: inherit; border-radius: 100px;
    background: rgba(255,255,255,.78); border: 1px solid rgba(20,20,40,.16);
    transition: border-color .2s, background .2s;
  }
  input:focus { background: #fff; border-color: var(--ink); outline: none; }
  input[aria-invalid="true"] { border-color: var(--error); }
  button {
    height: 44px; padding: 0 20px; font: 500 15px Inter, sans-serif; color: #fff; white-space: nowrap; border-radius: 100px;
    background: linear-gradient(135deg, rgba(30,30,36,.97), rgba(14,14,18,.96)); border: 1px solid rgba(255,255,255,.14);
    box-shadow: 0 10px 28px rgba(20,20,40,.18); cursor: pointer; transition: background .2s, transform .2s;
  }
  button:hover { background: linear-gradient(135deg, rgba(54,54,64,.98), rgba(30,30,36,.98)); }
  button:active { transform: translateY(1px); }
  :focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
  .msg { min-height: 1.6em; margin-top: 8px; font-size: 14px; color: var(--error); }

  /* The toy, in a glass-edged frame */
  .play {
    grid-area: play; position: relative; min-height: 0; border-radius: var(--r); overflow: hidden;
    background: #3A1620; border: 1px solid var(--glass-edge);
    box-shadow: 0 0 0 1px rgba(20,20,40,.05), 0 18px 48px rgba(40,14,24,.22);
  }
  .play iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; }

  /* Tablets and phones: one column, the toy first so it is seen straight away */
  @media (max-width: 900px) {
    :root { --gap: 16px; }
    body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; grid-template-areas: "bar" "play" "intro" "card"; }
    .bar { padding: 4px 4px 0; }
    .bar img { height: 26px; }
    .play { height: clamp(300px, 45vh, 520px); height: clamp(300px, 45dvh, 520px); }
    .intro { padding: 8px 4px 0; }
    h1 { font-size: 34px; margin-bottom: 10px; }
    .intro p { max-width: none; font-size: 15px; }
    .card { padding: 18px 18px 10px; }
  }
  @media (max-width: 420px) {
    .row { flex-direction: column; }
    input { flex: none; width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { .pill::before { animation: none; } }
</style>
</head>
<body>
  <header class="bar">
    <img src="/logo.png" alt="Eeza Sheren">
    <span class="pill">New site loading</span>
  </header>
  <main class="intro">
    <h1>Play while it loads.</h1>
    <p>I'm redesigning my portfolio. If I've given you a password, you can see my work now. If not, <a href="mailto:eezasheren@gmail.com">email me</a> or find me on <a href="https://www.linkedin.com/in/eeza">LinkedIn</a>.</p>
  </main>
  <form class="card" method="post">
    <label for="pw">Password</label>
    <div class="row">
      <input id="pw" name="password" type="password" autocomplete="current-password" required aria-describedby="msg"${message ? ' aria-invalid="true" autofocus' : ""}>
      <button type="submit">See my work</button>
    </div>
    <p class="msg" id="msg" role="alert">${message}</p>
  </form>
  <section class="play" aria-label="A toy to play with">
    <iframe src="/ball/?embed" title="Fidget ball: a ring of words you can drag, throw and spin" allow="autoplay"></iframe>
  </section>
</body>
</html>`;
