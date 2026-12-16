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

const page = (message) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Eeza Sheren: new site loading</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Bricolage+Grotesque:wght@600;700&display=swap" rel="stylesheet">
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; }
  :root { --paper: #F1F0DE; --ink: #212121; --teal: #065B5C; --coral: #E95341; --lime: #D5DA81; --lavender: #B2B0FC; --error: #A82E1D; }
  body {
    min-height: 100vh; min-height: 100dvh;
    display: flex; flex-direction: column; justify-content: space-between; gap: 48px;
    padding: clamp(24px, 4vw, 56px);
    font: 17px/1.55 Inter, system-ui, sans-serif; color: var(--ink);
    background: var(--paper) radial-gradient(circle, rgba(0,0,0,.12) 1px, transparent 1px) 0 0 / 24px 24px;
    -webkit-font-smoothing: antialiased;
  }
  /* The wordmark is the loading bar */
  .mark {
    position: relative; width: 100%; max-width: 1500px; margin: auto;
    aspect-ratio: 5110 / 900; overflow: hidden;
    background: rgba(33,33,33,.13);
    -webkit-mask: url(/logo.png) 52.2% 30.7% / 109% auto no-repeat;
    mask: url(/logo.png) 52.2% 30.7% / 109% auto no-repeat;
  }
  .mark::before {
    content: ""; position: absolute; inset: 0;
    background: linear-gradient(90deg, var(--teal) 0 30.2%, var(--coral) 30.2% 49.8%, var(--lavender) 49.8% 78.7%, var(--ink) 78.7%);
    animation: load 9s cubic-bezier(.6,0,.2,1) infinite;
  }
  @keyframes load {
    0%   { clip-path: inset(0 100% 0 0); }
    18%  { clip-path: inset(0 72% 0 0); }
    30%  { clip-path: inset(0 66% 0 0); }
    52%  { clip-path: inset(0 24% 0 0); }
    62%  { clip-path: inset(0 20% 0 0); }
    78%, 92% { clip-path: inset(0 0 0 0); }
    100% { clip-path: inset(0 0 0 100%); }
  }
  .foot { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); gap: 32px 64px; align-items: end; }
  h1 { font: 700 clamp(30px, 4vw, 52px)/1.05 "Bricolage Grotesque", sans-serif; letter-spacing: -.02em; margin-bottom: 14px; }
  .intro { max-width: 44ch; }
  a { color: var(--teal); font-weight: 600; text-underline-offset: 3px; }
  label { display: block; font-weight: 600; margin-bottom: 8px; }
  .row { display: flex; gap: 8px; }
  input {
    flex: 1; min-width: 0; height: 52px; padding: 0 18px; font: inherit; color: inherit;
    background: #fff; border: 1.5px solid var(--ink); border-radius: 12px;
  }
  input[aria-invalid="true"] { border-color: var(--error); }
  button {
    height: 52px; padding: 0 22px; font: 600 16px Inter, sans-serif; color: #fff; white-space: nowrap;
    background: var(--ink); border: 0; border-radius: 12px; cursor: pointer; transition: background .2s;
  }
  button:hover { background: var(--teal); }
  :focus-visible { outline: 3px solid var(--coral); outline-offset: 2px; }
  .msg { min-height: 1.55em; margin-top: 8px; font-size: 15px; color: var(--error); }
  @media (max-width: 1000px) { .foot { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 32px 40px; } }
  /* Phones: one column, full-width box and button */
  @media (max-width: 620px) {
    body { gap: 40px; }
    .mark { -webkit-mask-image: url(/logo-small.png); mask-image: url(/logo-small.png); }
    .foot { grid-template-columns: minmax(0, 1fr); }
    .row { flex-direction: column; }
    input { flex: none; width: 100%; }
  }
  /* Phones held sideways: smaller logo so the password box stays on screen */
  @media (max-height: 480px) and (min-width: 621px) {
    body { gap: 20px; padding-block: 20px; font-size: 16px; line-height: 1.45; }
    .mark { width: min(100%, 190vh); margin: auto 0; }
    h1 { font-size: 28px; margin-bottom: 8px; }
  }
  @media (prefers-reduced-motion: reduce) { .mark::before { animation: none; clip-path: inset(0 24% 0 0); } }
</style>
</head>
<body>
  <div class="mark" role="img" aria-label="Eeza Sheren"></div>
  <main class="foot">
    <div class="intro">
      <h1>New site loading</h1>
      <p>I'm redesigning my portfolio. If I've given you a password, you can still see my work. If not, <a href="mailto:eezasheren@gmail.com">email me</a> or find me on <a href="https://www.linkedin.com/in/eeza">LinkedIn</a>.</p>
    </div>
    <form method="post">
      <label for="pw">Password</label>
      <div class="row">
        <input id="pw" name="password" type="password" autocomplete="current-password" required aria-describedby="msg"${message ? ' aria-invalid="true" autofocus' : ""}>
        <button type="submit">See my work</button>
      </div>
      <p class="msg" id="msg" role="alert">${message}</p>
    </form>
  </main>
</body>
</html>`;
