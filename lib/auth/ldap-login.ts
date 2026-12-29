import { Client, InvalidCredentialsError } from "ldapts";
import { getLdapConfig, getLdapTlsOptions } from "@/lib/connectors/ldap-connector";

/** รับได้ทั้ง user, DOMAIN\user และ user@domain — คืน null ถ้ารูปแบบไม่ถูกต้อง */
export function normalizeUsername(input: string): string | null {
  const name = input.trim().replace(/^.*\\/, "").replace(/@.*$/, "").toLowerCase();
  // จำกัดตัวอักษร จึงนำไปใส่ใน LDAP filter ได้โดยไม่เกิด injection
  return /^[a-z0-9._-]{1,64}$/.test(name) ? name : null;
}

async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({
    url: getLdapConfig().url,
    timeout: 8000,
    connectTimeout: 8000,
    tlsOptions: getLdapTlsOptions(),
  });
  try {
    return await run(client);
  } finally {
    await client.unbind().catch(() => undefined);
  }
}

/** true = รหัสผ่านถูกต้อง, false = ไม่ถูกต้อง, throw = ติดต่อ AD ไม่ได้หรือตั้งค่าผิด */
export async function verifyAdPassword(username: string, password: string): Promise<boolean> {
  // LDAP ถือว่า bind ด้วยรหัสผ่านว่างสำเร็จ (unauthenticated bind) จึงต้องปฏิเสธเอง
  if (!password) return false;

  const cfg = getLdapConfig();
  if (!cfg.url || !cfg.baseDN || !cfg.bindDN || !cfg.bindPassword) {
    throw new Error("ตั้งค่า LDAP ไม่ครบ");
  }

  const userDN = await withClient(async (client) => {
    await client.bind(cfg.bindDN, cfg.bindPassword);
    const { searchEntries } = await client.search(cfg.baseDN, {
      scope: "sub",
      filter: `(&(objectCategory=person)(objectClass=user)(sAMAccountName=${username}))`,
      attributes: ["distinguishedName"],
      sizeLimit: 2,
    });
    return searchEntries.length === 1 ? searchEntries[0].dn : null;
  });
  if (!userDN) return false;

  return withClient(async (client) => {
    try {
      await client.bind(userDN, password);
      return true;
    } catch (err) {
      if (err instanceof InvalidCredentialsError) return false;
      throw err;
    }
  });
}
