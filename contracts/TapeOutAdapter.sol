// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces.sol";

/// @title TapeOutAdapter
/// @notice Small, reusable boundary for authenticated two-input TapeOut calls.
/// @dev The caller owns the match context and emits the returned trace. This
///      library deliberately does not implement game rules or choose winners.
library TapeOutAdapter {
    function evalBit(
        ITapeOutProcessor processor,
        uint256 callGas,
        uint256 circuitId,
        bool a,
        bool b
    ) internal view returns (bool result, bytes memory packedInput, bytes memory output) {
        packedInput = abi.encodePacked(uint8((a ? 1 : 0) | (b ? 2 : 0)));
        try processor.eval{gas: callGas}(circuitId, packedInput) returns (bytes memory rawOutput) {
            output = rawOutput;
            if (rawOutput.length == 1 && uint8(rawOutput[0]) <= 1) {
                result = uint8(rawOutput[0]) == 1;
            }
        } catch {
            output = bytes("");
        }
    }
}
