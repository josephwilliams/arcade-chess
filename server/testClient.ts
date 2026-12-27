import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "../shared/protocol";

type Of<T extends ServerMessage["t"]> = Extract<ServerMessage, { t: T }>;

/** A scripted player that records everything the server sends it. */
export class TestClient {
  readonly raw: string[] = [];
  private received: ServerMessage[] = [];
  private cursors = new Map<string, number>();
  private wake: () => void = () => {};

  private constructor(private socket: WebSocket, readonly token: string) {
    socket.on("message", (data) => {
      this.raw.push(data.toString());
      this.received.push(JSON.parse(data.toString()));
      this.wake();
    });
    this.send({ t: "hello", token });
  }

  static async connect(url: string, token: string = randomUUID()) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => socket.once("open", resolve).once("error", reject));
    return new TestClient(socket, token);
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
