export const tokenAbi = [
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "spender", type: "address" }, { name: "amount", type: "uint256" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "faucet", stateMutability: "nonpayable", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "owner", type: "address" }, { name: "spender", type: "address" }], outputs: [{ type: "uint256" }] },
] as const;

export const arcadeAbi = [
  { type: "function", name: "processor", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "commissionBps", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "createMatch", stateMutability: "nonpayable", inputs: [{ name: "game", type: "uint8" }, { name: "stake", type: "uint256" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "joinMatch", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "startMatch", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "submitCommitment", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }, { name: "commitment", type: "bytes32" }], outputs: [] },
  { type: "function", name: "revealChoice", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }, { name: "choice", type: "uint256" }, { name: "salt", type: "bytes32" }], outputs: [] },
  { type: "function", name: "recordRandomness", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "settle", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "cancelUnfunded", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "claimRefereeFailureRefund", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "claimInactivityRefund", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "claimForfeit", stateMutability: "nonpayable", inputs: [{ name: "matchId", type: "uint256" }], outputs: [] },
  { type: "function", name: "commitmentFor", stateMutability: "pure", inputs: [{ name: "matchId", type: "uint256" }, { name: "player", type: "address" }, { name: "game", type: "uint8" }, { name: "choice", type: "uint256" }, { name: "salt", type: "bytes32" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "getMatch", stateMutability: "view", inputs: [{ name: "matchId", type: "uint256" }], outputs: [{ name: "matchData", type: "tuple", components: [
    { name: "playerA", type: "address" }, { name: "playerB", type: "address" }, { name: "game", type: "uint8" }, { name: "phase", type: "uint8" }, { name: "stake", type: "uint256" }, { name: "createdAt", type: "uint256" }, { name: "fundedAt", type: "uint256" }, { name: "submissionDeadline", type: "uint256" }, { name: "revealDeadline", type: "uint256" }, { name: "randomnessBlock", type: "uint256" }, { name: "lastActivity", type: "uint256" }, { name: "commitmentA", type: "bytes32" }, { name: "commitmentB", type: "bytes32" }, { name: "choiceA", type: "uint256" }, { name: "choiceB", type: "uint256" }, { name: "submittedA", type: "bool" }, { name: "submittedB", type: "bool" }, { name: "revealedA", type: "bool" }, { name: "revealedB", type: "bool" }, { name: "randomnessRecorded", type: "bool" }, { name: "randomSeed", type: "bytes32" }, { name: "rangeStart", type: "uint256" }, { name: "target", type: "uint256" }, { name: "dieA", type: "uint256" }, { name: "dieB", type: "uint256" }, { name: "outcome", type: "uint8" }, { name: "settledAt", type: "uint256" },
  ] }] },
  { type: "function", name: "getPlayerMatchIds", stateMutability: "view", inputs: [{ name: "player", type: "address" }], outputs: [{ name: "matchIds", type: "uint256[]" }] },
  { type: "function", name: "getAllMatchIds", stateMutability: "view", inputs: [], outputs: [{ name: "matchIds", type: "uint256[]" }] },
  { type: "event", name: "MatchCreated", inputs: [{ name: "matchId", type: "uint256", indexed: true }, { name: "playerA", type: "address", indexed: true }, { name: "game", type: "uint8", indexed: false }, { name: "stake", type: "uint256", indexed: false }], anonymous: false },
  { type: "event", name: "TapeOutEvaluation", inputs: [{ name: "matchId", type: "uint256", indexed: true }, { name: "circuitId", type: "uint256", indexed: true }, { name: "inputs", type: "bytes", indexed: false }, { name: "outputs", type: "bytes", indexed: false }], anonymous: false },
  { type: "event", name: "MatchSettled", inputs: [
    { name: "matchId", type: "uint256", indexed: true }, { name: "game", type: "uint8", indexed: false }, { name: "round", type: "uint256", indexed: false },
    { name: "playerA", type: "address", indexed: true }, { name: "playerB", type: "address", indexed: true }, { name: "choiceA", type: "uint256", indexed: false }, { name: "choiceB", type: "uint256", indexed: false },
    { name: "target", type: "uint256", indexed: false }, { name: "dieA", type: "uint256", indexed: false }, { name: "dieB", type: "uint256", indexed: false }, { name: "outcome", type: "uint8", indexed: false },
    { name: "pot", type: "uint256", indexed: false }, { name: "commission", type: "uint256", indexed: false }, { name: "payoutA", type: "uint256", indexed: false }, { name: "payoutB", type: "uint256", indexed: false },
    { name: "randomSeed", type: "bytes32", indexed: false }, { name: "randomnessBlock", type: "uint256", indexed: false }, { name: "processorAddress", type: "address", indexed: false },
    { name: "xorCircuit", type: "uint256", indexed: false }, { name: "andCircuit", type: "uint256", indexed: false }, { name: "orCircuit", type: "uint256", indexed: false }, { name: "nandCircuit", type: "uint256", indexed: false }, { name: "ruleVersion", type: "uint256", indexed: false }
  ], anonymous: false },
  { type: "event", name: "MatchRefunded", inputs: [
    { name: "matchId", type: "uint256", indexed: true }, { name: "game", type: "uint8", indexed: false }, { name: "round", type: "uint256", indexed: false },
    { name: "playerA", type: "address", indexed: true }, { name: "playerB", type: "address", indexed: true }, { name: "reason", type: "string", indexed: false },
    { name: "refundA", type: "uint256", indexed: false }, { name: "refundB", type: "uint256", indexed: false }, { name: "ruleVersion", type: "uint256", indexed: false }
  ], anonymous: false },
  { type: "event", name: "MatchForfeited", inputs: [
    { name: "matchId", type: "uint256", indexed: true }, { name: "game", type: "uint8", indexed: false }, { name: "round", type: "uint256", indexed: false },
    { name: "winner", type: "address", indexed: true }, { name: "playerA", type: "address", indexed: false }, { name: "playerB", type: "address", indexed: false }, { name: "reason", type: "string", indexed: false },
    { name: "payout", type: "uint256", indexed: false }, { name: "commission", type: "uint256", indexed: false }, { name: "ruleVersion", type: "uint256", indexed: false }
  ], anonymous: false },
] as const;

export const tapeoutAbi = [
  { type: "function", name: "eval", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }, { name: "inputs", type: "bytes" }], outputs: [{ name: "outputs", type: "bytes" }] },
] as const;
