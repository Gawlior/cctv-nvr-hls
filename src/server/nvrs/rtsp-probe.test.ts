import net from "node:net";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { discoverNvrChannels, probeRtsp } from "./rtsp-probe";

function md5(value: string): string {
  return createHash("md5").update(value).digest("hex");
}

interface MockRequest {
  method: string;
  uri: string;
  headers: Record<string, string>;
  raw: string;
}

type MockHandler = (req: MockRequest, respond: (raw: string) => void) => void;

interface MockServer {
  port: number;
  close: () => Promise<void>;
}

async function startMockRtsp(handler: MockHandler): Promise<MockServer> {
  const server = net.createServer((socket) => {
    let buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      while (true) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd < 0) break;
        const raw = buffer.slice(0, headerEnd + 4);
        buffer = buffer.slice(headerEnd + 4);
        const lines = raw.split("\r\n");
        const [method, uri] = (lines[0] ?? "").split(" ");
        const headers: Record<string, string> = {};
        for (const line of lines.slice(1)) {
          const idx = line.indexOf(":");
          if (idx > 0) headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
        }
        handler({ method: method ?? "", uri: uri ?? "", headers, raw }, (response) => {
          socket.write(response);
        });
      }
    });
    socket.on("error", () => undefined);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

function rtspResponse(statusLine: string, cseq: string, headers: string[] = [], body = ""): string {
  const bodyBuffer = Buffer.from(body, "utf8");
  const lines = [statusLine, `CSeq: ${cseq}`, ...headers];
  if (body) {
    lines.push("Content-Type: application/sdp");
    lines.push(`Content-Length: ${bodyBuffer.length}`);
  } else {
    lines.push("Content-Length: 0");
  }
  return `${lines.join("\r\n")}\r\n\r\n${body}`;
}

function headerValue(header: string, name: string): string | null {
  const match = new RegExp(`(?:^|[,\\s])${name}=(?:"([^"]*)"|([^,\\s]+))`, "i").exec(header);
  if (!match) return null;
  return match[1] ?? match[2] ?? null;
}

const SDP = [
  "v=0",
  "o=- 1 1 IN IP4 192.168.1.100",
  "m=video 0 RTP/AVP 96",
  "a=rtpmap:96 H264/90000",
  "m=audio 0 RTP/AVP 97",
  "a=rtpmap:97 MPEG4-GENERIC/44100",
  "",
].join("\r\n");

const servers: MockServer[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    const server = servers.pop();
    if (server) await server.close();
  }
});

describe("probeRtsp", () => {
  it("authenticates with Digest auth and extracts tracks", async () => {
    let requests = 0;
    const mock = await startMockRtsp((req, respond) => {
      requests += 1;
      const cseq = req.headers.cseq ?? "1";
      const auth = req.headers.authorization;
      if (!auth) {
        expect(req.raw).not.toContain("secret");
        respond(
          rtspResponse("RTSP/1.0 401 Unauthorized", cseq, [
            'WWW-Authenticate: Digest realm="NVR", nonce="abc123", qop="auth", algorithm=MD5, opaque="op1"',
          ]),
        );
        return;
      }
      const uri = headerValue(auth, "uri") ?? "";
      const nonce = headerValue(auth, "nonce") ?? "";
      const nc = headerValue(auth, "nc") ?? "";
      const cnonce = headerValue(auth, "cnonce") ?? "";
      const qop = headerValue(auth, "qop") ?? "";
      const user = headerValue(auth, "username") ?? "";
      const expectedResponse = md5(
        `${md5("admin:NVR:secret")}:${nonce}:${nc}:${cnonce}:${qop}:${md5(`DESCRIBE:${uri}`)}`,
      );
      expect(user).toBe("admin");
      expect(nonce).toBe("abc123");
      expect(headerValue(auth, "response")).toBe(expectedResponse);
      expect(req.uri).toContain("channel=1&subtype=1");
      respond(rtspResponse("RTSP/1.0 200 OK", cseq, [], SDP));
    });
    servers.push(mock);

    const result = await probeRtsp({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "secret",
      channel: 1,
      streamType: "sub",
      connectHost: "127.0.0.1",
      timeoutMs: 2000,
    });

    expect(result.reachable).toBe(true);
    expect(result.authenticated).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.tracks).toEqual(["H264", "MPEG4-GENERIC"]);
    expect(requests).toBe(2);
  });

  it("reports invalid credentials when Digest auth is rejected", async () => {
    const mock = await startMockRtsp((req, respond) => {
      const cseq = req.headers.cseq ?? "1";
      respond(
        rtspResponse("RTSP/1.0 401 Unauthorized", cseq, [
          'WWW-Authenticate: Digest realm="NVR", nonce="abc123", qop="auth"',
        ]),
      );
    });
    servers.push(mock);

    const result = await probeRtsp({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "salah",
      channel: 1,
      streamType: "sub",
      connectHost: "127.0.0.1",
      timeoutMs: 2000,
    });

    expect(result.reachable).toBe(true);
    expect(result.authenticated).toBe(false);
    expect(result.statusCode).toBe(401);
    expect(result.error).toContain("401");
  });

  it("supports Basic authentication", async () => {
    const mock = await startMockRtsp((req, respond) => {
      const cseq = req.headers.cseq ?? "1";
      if (!req.headers.authorization) {
        respond(rtspResponse("RTSP/1.0 401 Unauthorized", cseq, ['WWW-Authenticate: Basic realm="NVR"']));
        return;
      }
      const expected = `Basic ${Buffer.from("admin:secret").toString("base64")}`;
      expect(req.headers.authorization).toBe(expected);
      respond(rtspResponse("RTSP/1.0 200 OK", cseq, [], SDP));
    });
    servers.push(mock);

    const result = await probeRtsp({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "secret",
      channel: 1,
      streamType: "sub",
      connectHost: "127.0.0.1",
      timeoutMs: 2000,
    });

    expect(result.authenticated).toBe(true);
    expect(result.statusCode).toBe(200);
  });

  it("reports unreachable when the RTSP port is closed", async () => {
    const temp = await startMockRtsp((_req, _respond) => undefined);
    const closedPort = temp.port;
    await temp.close();

    const result = await probeRtsp({
      host: "192.168.1.100",
      port: closedPort,
      brand: "dahua",
      username: "admin",
      password: "secret",
      channel: 1,
      streamType: "sub",
      connectHost: "127.0.0.1",
      timeoutMs: 1000,
    });

    expect(result.reachable).toBe(false);
    expect(result.authenticated).toBe(false);
  });

  it("returns timeout without hanging", async () => {
    const mock = await startMockRtsp(() => undefined);
    servers.push(mock);

    const result = await probeRtsp({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "secret",
      channel: 1,
      streamType: "sub",
      connectHost: "127.0.0.1",
      timeoutMs: 300,
    });

    expect(result.reachable).toBe(true);
    expect(result.authenticated).toBe(false);
    expect(result.error).toContain("Timeout");
  });
});

describe("discoverNvrChannels", () => {
  it("finds existing channels and marks missing channels empty", async () => {
    const mock = await startMockRtsp((req, respond) => {
      const cseq = req.headers.cseq ?? "1";
      const auth = req.headers.authorization;
      if (!auth) {
        respond(
          rtspResponse("RTSP/1.0 401 Unauthorized", cseq, [
            'WWW-Authenticate: Digest realm="NVR", nonce="abc123", qop="auth"',
          ]),
        );
        return;
      }
      const channelMatch = /channel=(\d+)/.exec(req.uri);
      const channel = channelMatch ? Number(channelMatch[1]) : 0;
      if (channel === 3) {
        respond(rtspResponse("RTSP/1.0 200 OK", cseq, [], SDP));
      } else {
        respond(rtspResponse("RTSP/1.0 404 Not Found", cseq));
      }
    });
    servers.push(mock);

    const result = await discoverNvrChannels({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "secret",
      maxChannels: 4,
      streamType: "sub",
      timeoutMs: 2000,
      concurrency: 2,
      connectHost: "127.0.0.1",
    });

    expect(result.reachable).toBe(true);
    expect(result.authenticated).toBe(true);
    expect(result.checkedChannels).toBe(4);
    expect(result.found.map((item) => item.channel)).toEqual([3]);
    expect(result.found[0].suggestedName).toBe("Kamera 3");
    expect(result.found[0].rtspUrlMasked).toContain("***:***@");
    expect(result.found[0].rtspUrlMasked).not.toContain("secret");
    expect(result.found[0].tracks).toEqual(["H264", "MPEG4-GENERIC"]);
  });

  it("stops early when credentials are rejected (401)", async () => {
    let received = 0;
    const mock = await startMockRtsp((req, respond) => {
      received += 1;
      respond(
        rtspResponse("RTSP/1.0 401 Unauthorized", req.headers.cseq ?? "1", [
          'WWW-Authenticate: Digest realm="NVR", nonce="abc123", qop="auth"',
        ]),
      );
    });
    servers.push(mock);

    const result = await discoverNvrChannels({
      host: "192.168.1.100",
      port: mock.port,
      brand: "dahua",
      username: "admin",
      password: "salah",
      maxChannels: 16,
      streamType: "sub",
      timeoutMs: 2000,
      connectHost: "127.0.0.1",
    });

    expect(result.authenticated).toBe(false);
    expect(result.statusCode).toBe(401);
    expect(result.found).toEqual([]);
    expect(received).toBeLessThanOrEqual(2);
  });
});
