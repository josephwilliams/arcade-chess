import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import { makePass, memberToken } from "../lib/pass";
import type { ClientMessage, ServerMessage } from "../shared/protocol";

// Tests sign their players in with this, unless the server under test was given its own.
process.env.PLAYER_PASS_SECRET ??= "test-secret-for-player-passes-only";

type Of<T extends ServerMessage["t"]> = Extract<ServerMessage, { t: T }>;

/** A scripted player that records everything the server sends it. */
export class TestClient {
  readonly raw: string[] = [];
  private received: ServerMessage[] = [];
  private cursors = new Map<string, number>();
  private wake: () => void = () => {};

  /** What the server calls this player once signed in: the key to their profile. */
  readonly member: string;

  private constructor(private socket: WebSocket, readonly token: string, pass: string | undefined) {
    this.member = memberToken(token);
    socket.on("message", (data) => {
      this.raw.push(data.toString());
      this.received.push(JSON.parse(data.toString()));
      this.wake();
    });
    this.send({ t: "hello", token, pass });
  }

  /** Signed in as `token`, unless `guest`. */
  static async connect(url: string, token: string = randomUUID(), { guest = false, name = null as string | null } = {}) {
    const pass = guest ? undefined : await makePass({ id: token, name });
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => socket.once("open", resolve).once("error", reject));
    return new TestClient(socket, token, pass);
  }

  /** Resolves with the close code once the server hangs up. */
  closed(): Promise<number> {
    return new Promise((resolve) => this.socket.once("close", resolve));
  }

  send(message: ClientMessage) {
    this.socket.send(JSON.stringify(message));
  }

  /** The next message of type `t`. Each type is read in order, independently of the others. */
  async next<T extends ServerMessage["t"]>(t: T, where: (m: Of<T>) => boolean = () => true): Promise<Of<T>> {
    for (;;) {
      for (let i = this.cursors.get(t) ?? 0; i < this.received.length; i++) {
        const message = this.received[i];
        this.cursors.set(t, i + 1);
        if (message.t === t && where(message as Of<T>)) return message as Of<T>;
      }
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }

  close() {
    this.socket.close();
  }
}
