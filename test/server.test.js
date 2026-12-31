const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, test } = require("node:test");
const { createServer, parseUkLegislation } = require("../server");

const mockAnalysis = {
  summary: "The supplied excerpt says notice is required within 10 days."
};
const legalSources = "[S1] Sample Civil Code, section 2\nNotice must be given within 10 days.";

let appServer;
let ollamaServer;
let appOrigin;
let originalOllamaUrl;
let chatRequests = 0;
let modelResponse = mockAnalysis;
let lastChatPayload;
const ukSectionXml = `<Legislation RestrictExtent="E+W"><ukm:Metadata>
  <dc:title>Sample &amp; Safety Act</dc:title>
  <dc:modified>2026-12-08</dc:modified>
  <dct:valid>2026-12-02</dct:valid>
</ukm:Metadata><Body><P1 DocumentURI="http://www.legislation.gov.uk/ukpga/2025/8/section/3">
  <Pnumber>3</Pnumber><P1para>Notice must be given within <Emphasis>ten days</Emphasis>.</P1para>
</P1></Body></Legislation>`;

before(async () => {
  originalOllamaUrl = process.env.OLLAMA_URL;
  ollamaServer = http.createServer(async (request, response) => {
    if (request.url === "/api/tags") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ models: [
        { name: "test-model:latest" },
        { name: "qwen2.5:7b" },
        { name: "qwen2.5:1.5b" }
      ] }));
      return;
    }
    if (request.url === "/api/chat") {
      chatRequests += 1;
      let body = "";
      for await (const chunk of request) body += chunk;
      const input = JSON.parse(body);
      assert.equal(input.model, "test-model:latest");
      assert.equal(input.stream, false);
      lastChatPayload = input;
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ message: { content: JSON.stringify(modelResponse) } }));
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

test("local model discovery and legal information requests return a concise summary", async () => {
  const modelResponse = await fetch(`${appOrigin}/api/models`);
  assert.equal(modelResponse.status, 200);
  assert.deepEqual(await modelResponse.json(), {
    connected: true,
    models: [
      { name: "qwen2.5:1.5b" },
      { name: "qwen2.5:7b" },
      { name: "test-model:latest" }
    ]
  });

  const response = await fetch(`${appOrigin}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
    jurisdiction: "Example jurisdiction",
    question: "What does this notice provision say?",
    facts: "A delivery was delayed; the reason is disputed.",
    argumentsA: "The written schedule was material.",
    argumentsB: "The delay was outside the supplier's control.",
    legalSources,
    model: "test-model:latest"
    })
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).analysis, mockAnalysis);
  assert.equal(chatRequests, 1);
  assert.match(lastChatPayload.messages[0].content, /do not provide legal advice/i);
  assert.match(lastChatPayload.messages[0].content, /cannot provide that/i);
  assert.match(lastChatPayload.messages[1].content, /Sample Civil Code/);
});

test("invalid inputs do not reach Ollama", async () => {
  const response = await fetch(`${appOrigin}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jurisdiction: "Example jurisdiction", question: "Explain this rule" })
  });
  assert.equal(response.status, 400);
  assert.equal(chatRequests, 1);
});

test("empty model summaries are rejected", async () => {
  modelResponse = { summary: " " };
  try {
    const response = await fetch(`${appOrigin}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jurisdiction: "Example jurisdiction",
        question: "What does this notice provision say?",
        facts: "",
        argumentsA: "",
        argumentsB: "",
        legalSources,
        model: "test-model:latest"
      })
    });
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /source-grounded format/);
    assert.equal(chatRequests, 2);
  } finally {
    modelResponse = mockAnalysis;
  }
});

test("official UK source parsing returns current-version metadata and section text", () => {
  const parsed = parseUkLegislation(
    "ukpga/2025/8/section/3",
    ukSectionXml,
    "2026-12-31T12:00:00.000Z"
  );
  assert.equal(parsed.title, "Sample & Safety Act");
  assert.equal(parsed.validFrom, "2026-12-02");
  assert.equal(parsed.lastUpdated, "2026-12-08");
  assert.match(parsed.sourceText, /Notice must be given within ten days/);
  assert.equal(parsed.territorialExtent, "E+W");
  assert.equal(parsed.url, "https://www.legislation.gov.uk/ukpga/2025/8/section/3/data.xml");
});

test("official UK lookup rejects unsupported or not-yet-effective references", async () => {
  const invalid = await fetch(`${appOrigin}/api/legal/uk-source?reference=https://example.com`);
  assert.equal(invalid.status, 400);

  assert.throws(
    () => parseUkLegislation(
      "ukpga/2025/8/section/3",
      ukSectionXml.replace("2026-12-02</dct:valid>", "2027-01-02</dct:valid>"),
      "2026-12-31T12:00:00.000Z"
    ),
    /not yet in force/
  );
});

test("static app responses set local-only security headers", async () => {
  const response = await fetch(appOrigin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-security-policy"), /connect-src 'self'/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
});

test("French and Lingala dashboard routes serve their locale bundles", async () => {
  for (const [route, sampleTranslation] of [
    ["/fr/", "Bonjour Alex"],
    ["/ln/", "Mbote na ntɔngɔ, Alex"]
  ]) {
    const page = await fetch(`${appOrigin}${route}`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /locale\.js/);

    const locale = await fetch(`${appOrigin}${route}locale.js`);
    assert.equal(locale.status, 200);
    assert.match(locale.headers.get("content-type"), /javascript/);
    assert.match(await locale.text(), new RegExp(sampleTranslation));
  }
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
    body: JSON.stringify({ facts: "x".repeat(100_000) })
  });
  assert.equal(oversized.status, 413);
  assert.equal(chatRequests, 2);
});
