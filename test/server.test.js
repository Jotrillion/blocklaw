const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, test } = require("node:test");
const { createServer } = require("../server");

const mockAnalysis = {
  assessment: "indeterminate",
  strength: "limited",
  summary: "The supplied scenario leaves material questions unresolved.",
  reasoning: "Both sides offer relevant arguments, but the facts and governing standard are incomplete.",
  factorsForA: ["Side A identifies a disputed record."],
  factorsForB: ["Side B contests the interpretation."],
  uncertainties: ["The applicable legal standard was not provided."],
  assumptions: ["The supplied summaries are accurate descriptions of each side's position."]
};

let appServer;
let ollamaServer;
let appOrigin;
let originalOllamaUrl;
let chatRequests = 0;

before(async () => {
  originalOllamaUrl = process.env.OLLAMA_URL;
  ollamaServer = http.createServer(async (request, response) => {
    if (request.url === "/api/tags") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ models: [{ name: "test-model:latest" }] }));
      return;
    }
    if (request.url === "/api/chat") {
      chatRequests += 1;
      let body = "";
      for await (const chunk of request) body += chunk;
      const input = JSON.parse(body);
      assert.equal(input.model, "test-model:latest");
      assert.equal(input.stream, false);
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ message: { content: JSON.stringify(mockAnalysis) } }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await new Promise((resolve) => ollamaServer.listen(0, "127.0.0.1", resolve));
  const ollamaPort = ollamaServer.address().port;
  process.env.OLLAMA_URL = `http://127.0.0.1:${ollamaPort}`;

  appServer = createServer();
  await new Promise((resolve) => appServer.listen(0, "127.0.0.1", resolve));
  appOrigin = `http://127.0.0.1:${appServer.address().port}`;
});

after(async () => {
  if (originalOllamaUrl === undefined) delete process.env.OLLAMA_URL;
  else process.env.OLLAMA_URL = originalOllamaUrl;
  await Promise.all([appServer, ollamaServer].map((server) => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
});

test("local model discovery and scenario analysis return a validated result", async () => {
  const modelResponse = await fetch(`${appOrigin}/api/models`);
  assert.equal(modelResponse.status, 200);
  assert.deepEqual(await modelResponse.json(), { connected: true, models: [{ name: "test-model:latest" }] });

  const response = await fetch(`${appOrigin}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      partyA: "Side A",
      partyB: "Side B",
      context: "Hypothetical contract dispute",
      facts: "A delivery was delayed; the reason is disputed.",
      argumentsA: "The written schedule was material.",
      argumentsB: "The delay was outside the supplier's control.",
      model: "test-model:latest"
    })
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).analysis, mockAnalysis);
  assert.equal(chatRequests, 1);
});

test("invalid inputs do not reach Ollama", async () => {
  const response = await fetch(`${appOrigin}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ partyA: "Side A", partyB: "Side B" })
  });
  assert.equal(response.status, 400);
  assert.equal(chatRequests, 1);
});

test("static app responses set local-only security headers", async () => {
  const response = await fetch(appOrigin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("model discovery reports unavailable Ollama without a false connected state", async () => {
  const savedUrl = process.env.OLLAMA_URL;
  process.env.OLLAMA_URL = "http://127.0.0.1:1";
  try {
    const response = await fetch(`${appOrigin}/api/models`);
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.connected, false);
    assert.deepEqual(payload.models, []);
    assert.match(payload.error, /Could not reach Ollama/);
  } finally {
    process.env.OLLAMA_URL = savedUrl;
  }
});

test("local-only model configuration and request-size limits are enforced", async () => {
  const savedUrl = process.env.OLLAMA_URL;
  process.env.OLLAMA_URL = "https://example.com";
  try {
    const modelsResponse = await fetch(`${appOrigin}/api/models`);
    const models = await modelsResponse.json();
    assert.equal(models.connected, false);
    assert.match(models.error, /only connects to an Ollama service on this computer/);
  } finally {
    process.env.OLLAMA_URL = savedUrl;
  }

  const oversized = await fetch(`${appOrigin}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ facts: "x".repeat(20_000) })
  });
  assert.equal(oversized.status, 413);
  assert.equal(chatRequests, 1);
});
