# Blocklaw

Blocklaw is a prototype for organizing case administration and maintaining a verifiable record of procedural events. The dashboard includes an optional, local-only scenario comparison backed by Ollama. The Solidity contract is a separate integrity-log primitive.

## Run the dashboard and local AI

Requirements: Node.js 20+ and [Ollama](https://ollama.com/) installed on this computer.

1. Start Ollama and download a model, for example:

   ```sh
   ollama pull qwen2.5:7b
   ```

2. From this folder, start Blocklaw:

   ```sh
   npm start
   ```

3. Open `http://127.0.0.1:4173` and use **Refresh local models**. Choose an installed model to enable the scenario comparison.

Run the focused server tests with `npm test`. No npm packages are required.

Blocklaw binds its web server to loopback and only connects to an Ollama service on loopback (`127.0.0.1:11434` by default). It has no cloud AI integration and does not send prompts to a third party. Ollama/model installation and model downloads are separate from analysis. Blocklaw does not save prompts or generated analyses; the selected Ollama installation runs the inference locally.

The analyzer accepts anonymized scenario facts and each side's arguments. It returns a qualitative comparative assessment, supporting points, assumptions, and uncertainties. It does not provide calibrated probabilities, legal advice, legal research, or a ruling. Model output may be wrong or biased. Do not enter real names, confidential or privileged material, or personal/sensitive information; do not use the output as the basis for a real legal decision.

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
