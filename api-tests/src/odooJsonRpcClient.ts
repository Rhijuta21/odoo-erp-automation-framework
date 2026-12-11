import { APIRequestContext } from "@playwright/test";

/** Thin JSON-RPC wrapper over Odoo's /web/dataset/call_kw, backed by a
 * Playwright APIRequestContext (shares its cookie jar across calls). */
export class OdooJsonRpcClient {
  private uid: number | null = null;

  constructor(
    private readonly request: APIRequestContext,
    private readonly db: string
  ) {}

  async authenticate(login: string, password: string): Promise<number> {
    const response = await this.request.post("/web/session/authenticate", {
      data: { jsonrpc: "2.0", method: "call", params: { db: this.db, login, password } },
    });
    const body = await response.json();
    if (!response.ok() || !body.result?.uid) {
      throw new Error(`Authentication failed: ${JSON.stringify(body)}`);
    }
    this.uid = body.result.uid;
    return this.uid;
  }

  async call<T = any>(model: string, method: string, args: unknown[] = [], kwargs: Record<string, unknown> = {}): Promise<T> {
    const response = await this.request.post("/web/dataset/call_kw", {
      data: { jsonrpc: "2.0", method: "call", params: { model, method, args, kwargs } },
    });
    const body = await response.json();
    if (body.error) {
      throw new Error(`${model}.${method} failed: ${JSON.stringify(body.error, null, 2)}`);
    }
    return body.result as T;
  }

  async create(model: string, values: Record<string, unknown>, context: Record<string, unknown> = {}): Promise<number> {
    const ids = await this.call<number[]>(model, "create", [[values]], { context });
    return ids[0];
  }

  async write(model: string, ids: number[], values: Record<string, unknown>): Promise<void> {
    await this.call(model, "write", [ids, values]);
  }

  async searchRead<T = any>(model: string, domain: unknown[], fields: string[] = []): Promise<T[]> {
    return this.call<T[]>(model, "search_read", [domain, fields]);
  }

  async callButton<T = any>(model: string, ids: number[], method: string, args: unknown[] = []): Promise<T> {
    return this.call<T>(model, method, [ids, ...args]);
  }
}
