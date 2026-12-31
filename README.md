# Blocklaw

Blocklaw is a prototype for organizing case administration and maintaining a verifiable record of procedural events. The dashboard includes an optional, local-only legal information assistant backed by Ollama. The Solidity contract is a separate integrity-log primitive.

## Run the dashboard and local AI

Requirements: Node.js 20+ and [Ollama](https://ollama.com/) installed on this computer.

1. Start Ollama and download a small model for faster responses on CPU:

   ```sh
   ollama pull qwen2.5:1.5b
   ```

   Larger models such as `qwen2.5:7b` can take several minutes on CPU. Blocklaw requests a short summary and returns a timeout error after 90 seconds.

2. From this folder, start Blocklaw:

   ```sh
   npm start
   ```

3. Open `http://127.0.0.1:4173` and use **Refresh local models**. Choose an installed model to enable the legal-information assistant.

The dashboard is also available in French at `http://127.0.0.1:4173/fr/` and Lingala at `http://127.0.0.1:4173/ln/`. Their locale files are in `fr/` and `ln/`; both versions use the same local-only application and data.

Run the focused server tests with `npm test`. No npm packages are required.

Blocklaw binds its web server to loopback and only connects to an Ollama service on loopback (`127.0.0.1:11434` by default). It has no cloud AI integration and does not send prompts to a third party. Ollama/model installation and model downloads are separate from analysis. Blocklaw does not save prompts or generated analyses; the selected Ollama installation runs the inference locally.

The assistant provides general legal information, not legal advice or representation by a lawyer. For UK legislation, enter a section reference such as `ukpga/1974/37/section/1` and click **Fetch official current text**. Blocklaw requests the section's XML from `legislation.gov.uk`, extracts its text, title, territorial extent, valid-from date, and source-modified date, and records the retrieval time in the prompt. References are restricted to recognized UK legislation identifier formats and fetched only from the official HTTPS host. The endpoint must return version metadata that is not future-dated or the lookup fails closed. This checks what the official service publishes at retrieval time; it does not establish that the provision applies to a user's circumstances, verify case law or procedural rules, or interpret legal effect. Automatic retrieval currently covers UK legislative sections only—not every jurisdiction or source type.

For California statutes, the form links to the official California Legislative Information code search; users must check the section and amendment/currentness there and paste the relevant source text. For other jurisdictions, provide the official source text and its citation/date manually. Blocklaw does not automatically verify those sources. The model returns only a short explanation of supplied excerpts; it does not apply law as a conclusion to a person's case, recommend actions or legal strategy, or predict outcomes. Except for retrieved UK version metadata, Blocklaw does not verify authority, completeness, currency, or applicability. AI output may be wrong or biased. Do not enter real names, confidential or privileged material, or personal/sensitive information, and do not rely on the output to make a legal decision.

The dashboard's sample case data is stored in this browser's local storage. Opening `index.html` directly still shows the demo dashboard, but API/model features require `npm start`.

## Smart contract

`contracts/Blocklaw.sol` targets Solidity 0.8.24. It supports administrator-assigned clerk, counsel, verifier, and judge roles; case registration; evidence- and argument-hash submission; independent evidence-verification attestations; procedural status changes; and anchoring a decision hash. It does not evaluate evidence, establish facts, determine legal rights, or decide cases. A verification event only records that a designated verifier performed an off-chain check; it does not assert that a proposition is true or admissible.

Compile with a Solidity 0.8.24-compatible compiler, for example:

```sh
solc --bin --abi contracts/Blocklaw.sol
```

### Privacy and deployment cautions

- This is a prototype, not a court system, legal service, or production-ready contract.
- Public-chain transactions and events are visible and permanent. Submit only commitments to data, such as a properly salted cryptographic hash; never submit names, case details, arguments, evidence contents, or unsalted hashes of guessable material.
- A hash proves only that bytes match a commitment; it does not prove that a claim is authentic, admissible, complete, or true.
- Role administration, key recovery, jurisdictional rules, retention, access control, and independent security review are not implemented.
