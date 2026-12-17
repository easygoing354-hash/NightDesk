/** A problem getting data, with a message that is safe to show on screen. */
export class DataError extends Error {
  constructor(
    message: string,
    /** HTTP status NightDesk's own API should answer with. */
    readonly status: number,
  ) {
    super(message);
    this.name = "DataError";
  }
}

/** Turns any error into the JSON answer NightDesk's API routes send back. */
export function errorResponse(err: unknown, what: string): Response {
  if (err instanceof DataError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error(`${what} failed`, err);
  return Response.json({ error: "Something went wrong getting the data." }, { status: 500 });
}

/** A small in-memory cache shared by everyone using this server. */
export class TimedCache<T> {
  private items = new Map<string, { at: number; value: T }>();
  constructor(
    private readonly ttlMs: number,
    private readonly maxItems = 500,
  ) {}

  get(key: string): T | undefined {
    const hit = this.items.get(key);
    if (!hit) return undefined;
    if (Date.now() - hit.at > this.ttlMs) {
      this.items.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T) {
    if (this.items.size >= this.maxItems) {
      const oldest = this.items.keys().next().value;
      if (oldest !== undefined) this.items.delete(oldest);
    }
    this.items.set(key, { at: Date.now(), value });
  }
}
