# End-to-end check of compulsory 2FA against the live auth server + database,
# using a throwaway account that is deleted at the end. Prints results only.
import base64, hashlib, hmac, json, os, secrets, struct, time, urllib.request, urllib.error
BASE = "http://ob-kong:8000"; ANON = os.environ["ANON"]; SRK = os.environ["SRK"]
def call(method, path, key, token=None, body=None):
    h = {"apikey": key, "Content-Type": "application/json", "Authorization": f"Bearer {token or key}"}
    req = urllib.request.Request(BASE + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=20) as r: t = r.read(); return r.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read(); 
        try: return e.code, json.loads(t)
        except Exception: return e.code, t.decode()[:200]
def totp(secret):
    k = base64.b32decode(secret + "=" * (-len(secret) % 8)); c = struct.pack(">Q", int(time.time()) // 30)
    d = hmac.new(k, c, hashlib.sha1).digest(); o = d[-1] & 15
    return f"{(struct.unpack('>I', d[o:o+4])[0] & 0x7fffffff) % 1000000:06d}"
def aal(tok): p = tok.split(".")[1]; return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4))).get("aal")
email = f"e2e-mfa-{secrets.token_hex(4)}@example.invalid"; pw = secrets.token_urlsafe(18); uid = None
try:
    s, u = call("POST", "/auth/v1/admin/users", SRK, body={"email": email, "password": pw, "email_confirm": True}); uid = u["id"]; print("create test user:", s)
    s, b = call("POST", "/auth/v1/admin/users", SRK, body={"email": "x"+email, "password": "short1", "email_confirm": True}); print("9-char-or-less password rejected:", s >= 400, s)
    if s < 400: call("DELETE", f"/auth/v1/admin/users/{b['id']}", SRK)
    s, t = call("POST", "/auth/v1/token?grant_type=password", ANON, body={"email": email, "password": pw}); tok1 = t["access_token"]; print("password sign-in:", s, "aal =", aal(tok1))
    s, rows = call("GET", f"/rest/v1/profiles?select=id", ANON, tok1); print("aal1 reads profiles ->", s, "rows =", len(rows) if isinstance(rows, list) else rows)
    s, rows = call("GET", f"/rest/v1/candidate_records?select=user_id", ANON, tok1); print("aal1 reads candidate_records ->", s, "rows =", len(rows) if isinstance(rows, list) else rows)
    s, rows = call("GET", f"/rest/v1/modules?select=id", ANON, tok1); print("aal1 reads modules ->", s, "rows =", len(rows) if isinstance(rows, list) else rows)
    s, f = call("POST", "/auth/v1/factors", ANON, tok1, {"factor_type": "totp", "issuer": "E2E", "friendly_name": "e2e"}); print("enrol TOTP:", s, "has QR:", "qr_code" in (f.get("totp") or {}))
    fid, sec = f["id"], f["totp"]["secret"]
    s, c = call("POST", f"/auth/v1/factors/{fid}/challenge", ANON, tok1, {}); s2, bad = call("POST", f"/auth/v1/factors/{fid}/verify", ANON, tok1, {"challenge_id": c["id"], "code": "000000"}); print("wrong code rejected:", s2 >= 400, s2)
    s, c = call("POST", f"/auth/v1/factors/{fid}/challenge", ANON, tok1, {}); s, v = call("POST", f"/auth/v1/factors/{fid}/verify", ANON, tok1, {"challenge_id": c["id"], "code": totp(sec)}); tok2 = v["access_token"]; print("correct code accepted:", s, "aal =", aal(tok2))
    s, rows = call("GET", f"/rest/v1/profiles?select=id", ANON, tok2); print("aal2 reads profiles ->", s, "rows =", len(rows) if isinstance(rows, list) else rows, "(expect 1: own)")
    s, rows = call("GET", f"/rest/v1/modules?select=id", ANON, tok2); print("aal2 reads modules ->", s, "rows =", len(rows) if isinstance(rows, list) else rows)
    s, rows = call("GET", f"/rest/v1/candidate_records?select=user_id", ANON, tok2); print("aal2 reads others' candidate_records ->", s, "rows =", len(rows) if isinstance(rows, list) else rows, "(expect 0)")
    s, t = call("POST", "/auth/v1/token?grant_type=password", ANON, body={"email": email, "password": pw}); tok3 = t["access_token"]
    s, f2 = call("POST", "/auth/v1/factors", ANON, tok3, {"factor_type": "totp", "friendly_name": "attacker"}); print("aal1 can't add a 2nd authenticator:", s >= 400, s)
    s, rows = call("GET", f"/rest/v1/profiles?select=id", ANON); print("anon key reads profiles ->", s, "rows =", len(rows) if isinstance(rows, list) else rows)
finally:
    if uid: s, _ = call("DELETE", f"/auth/v1/admin/users/{uid}", SRK); print("delete test user:", s)
