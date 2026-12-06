import { mkdir, writeFile } from "node:fs/promises";
import { createPublicClient, encodeFunctionData, http, keccak256 } from "viem";

const RPC_URL = process.env.X_LAYER_RPC_URL || process.env.VITE_XLAYER_RPC_URL || "https://rpc.xlayer.tech";
const PROCESSOR = process.env.VITE_TAPEOUT_PROCESSOR_ADDRESS || "0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF";
const EXPECTED_CHAIN_ID = 196;
const CANDIDATES = [1, 2, 3, 4, 5, 6, 10, 13];
const EIP1967_SLOTS = {
  implementation: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
  admin: "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
  beacon: "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee6d8bd3c0e0b2e7c6e3f8",
};

const processorAbi = [
  { name: "nextId", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  {
    name: "circuitInfo",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [
      { name: "nIn", type: "uint32" },
      { name: "nOut", type: "uint32" },
      { name: "nState", type: "uint32" },
      { name: "gateCount", type: "uint32" },
    ],
  },
  {
    name: "netlist",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "id", type: "uint256" }],
    outputs: [{ type: "bytes" }],
  },
  {
    name: "eval",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "id", type: "uint256" }, { name: "inputs", type: "bytes" }],
    outputs: [{ type: "bytes" }],
  },
];

const expected = {
  1: { name: "AND", nIn: 2, nOut: 1, fn: (bits) => bits[0] & bits[1] },
  2: { name: "OR", nIn: 2, nOut: 1, fn: (bits) => bits[0] | bits[1] },
  3: { name: "NAND", nIn: 2, nOut: 1, fn: (bits) => Number(!(bits[0] & bits[1])) },
  4: { name: "XOR", nIn: 2, nOut: 1, fn: (bits) => bits[0] ^ bits[1] },
  5: { name: "XOR_REF", nIn: 2, nOut: 1, fn: (bits) => bits[0] ^ bits[1] },
  6: { name: "MAJORITY_3", nIn: 3, nOut: 1, fn: (bits) => Number(bits.reduce((sum, bit) => sum + bit, 0) >= 2) },
  10: { name: "ANY_OF_3", nIn: 3, nOut: 1, fn: (bits) => Number(bits.some(Boolean)) },
  13: {
    name: "TWO_BIT_ADDER",
    nIn: 4,
    nOut: 3,
    fn: (bits) => {
      const sum = (bits[0] | (bits[1] << 1)) + (bits[2] | (bits[3] << 1));
      return (sum & 1) | (((sum >> 1) & 1) << 1) | (((sum >> 2) & 1) << 2);
    },
  },
};

const packBits = (bits) => {
  let value = 0;
  bits.forEach((bit, index) => { value |= (bit & 1) << index; });
  return `0x${value.toString(16).padStart(2, "0")}`;
};

const outputBits = (hex, count) => {
  const byte = Number.parseInt(hex.slice(2, 4) || "00", 16);
  return Array.from({ length: count }, (_, index) => (byte >> index) & 1);
};

const tupleToObject = (tuple, keys) => Object.fromEntries(keys.map((key, index) => [key, Number(tuple[index])]));

async function main() {
  const publicClient = createPublicClient({ transport: http(RPC_URL) });
  const report = {
    generatedAt: new Date().toISOString(),
    status: "error",
    rpcUrl: RPC_URL,
    expectedChainId: EXPECTED_CHAIN_ID,
    processor: PROCESSOR,
    readOnlyOnly: true,
    candidates: [],
  };

  try {
    report.chainId = Number(await publicClient.getChainId());
    if (report.chainId !== EXPECTED_CHAIN_ID) throw new Error(`expected chain ${EXPECTED_CHAIN_ID}, got ${report.chainId}`);
    const bytecode = await publicClient.getBytecode({ address: PROCESSOR });
    if (!bytecode || bytecode === "0x") throw new Error("processor has no deployed bytecode");
    report.bytecodeLength = (bytecode.length - 2) / 2;
    report.bytecodeHash = keccak256(bytecode);
    report.nextId = Number(await publicClient.readContract({ address: PROCESSOR, abi: processorAbi, functionName: "nextId" }));
    report.upgradeability = {
      eip1967Slots: {},
      selectorPresence: {
        implementation: bytecode.toLowerCase().includes("5c60da1b"),
        admin: bytecode.toLowerCase().includes("f851a440"),
        upgradeTo: bytecode.toLowerCase().includes("3659cfe6"),
        upgradeToAndCall: bytecode.toLowerCase().includes("4f1ef286"),
      },
      observation: "Selector scan and EIP-1967 slot reads are evidence only; absence does not prove immutability.",
    };
    for (const [name, slot] of Object.entries(EIP1967_SLOTS)) {
      try {
        report.upgradeability.eip1967Slots[name] = await publicClient.getStorageAt({ address: PROCESSOR, slot });
      } catch (error) {
        report.upgradeability.eip1967Slots[name] = { error: error.shortMessage || error.message };
      }
    }

    for (const id of CANDIDATES) {
      const spec = expected[id];
      const entry = { id, name: spec.name, status: "error", truthTable: [], gasEstimates: [] };
      report.candidates.push(entry);
      try {
        const info = await publicClient.readContract({ address: PROCESSOR, abi: processorAbi, functionName: "circuitInfo", args: [BigInt(id)] });
        entry.circuitInfo = tupleToObject(info, ["nIn", "nOut", "nState", "gateCount"]);
        entry.netlist = await publicClient.readContract({ address: PROCESSOR, abi: processorAbi, functionName: "netlist", args: [BigInt(id)] });
        entry.netlistBytes = (entry.netlist.length - 2) / 2;
        entry.netlistHash = keccak256(entry.netlist);
        const inputCount = 1 << spec.nIn;
        let allPass = true;
        for (let input = 0; input < inputCount; input += 1) {
          const bits = Array.from({ length: spec.nIn }, (_, index) => (input >> index) & 1);
          const packed = packBits(bits);
          const output = await publicClient.readContract({ address: PROCESSOR, abi: processorAbi, functionName: "eval", args: [BigInt(id), packed] });
          const got = outputBits(output, spec.nOut);
          const expectedValue = spec.fn(bits);
          const expectedOutput = spec.nOut === 1 ? [expectedValue] : outputBits(`0x${expectedValue.toString(16).padStart(2, "0")}`, spec.nOut);
          const pass = got.every((bit, index) => bit === expectedOutput[index]);
          allPass &&= pass;
          entry.truthTable.push({ input: packed, output, expected: `0x${expectedValue.toString(16).padStart(2, "0")}`, pass });
          try {
            const data = encodeFunctionData({ abi: processorAbi, functionName: "eval", args: [BigInt(id), packed] });
            entry.gasEstimates.push(Number(await publicClient.estimateGas({ to: PROCESSOR, data })));
          } catch (error) {
            entry.gasEstimates.push(null);
            entry.gasEstimateError = error.shortMessage || error.message;
          }
        }
        entry.status = allPass ? "verified" : "mismatch";
      } catch (error) {
        entry.error = error.shortMessage || error.message;
      }
    }
    report.status = report.candidates.every((candidate) => candidate.status === "verified") ? "verified" : "partial";
  } catch (error) {
    report.error = error.shortMessage || error.message;
  }

  await mkdir("reports", { recursive: true });
  await writeFile("reports/tapeout-verification.json", `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  if (report.status === "error") process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
