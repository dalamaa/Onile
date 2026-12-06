// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MockTapeOut {
    bool public shouldRevert;
    bool public forceZero;

    function setShouldRevert(bool value) external {
        shouldRevert = value;
    }

    function setForceZero(bool value) external {
        forceZero = value;
    }

    function eval(uint256 circuitId, bytes calldata inputs) external view returns (bytes memory) {
        require(!shouldRevert, "mock tapeout failure");
        require(inputs.length >= 1, "missing input");
        if (forceZero) return abi.encodePacked(uint8(0));
        uint8 packed = uint8(inputs[0]);
        bool a = (packed & 1) != 0;
        bool b = (packed & 2) != 0;
        uint8 output;
        if (circuitId == 1) output = a && b ? 1 : 0;
        else if (circuitId == 2) output = a || b ? 1 : 0;
        else if (circuitId == 3) output = a && b ? 0 : 1;
        else if (circuitId == 4 || circuitId == 5) output = a != b ? 1 : 0;
        else if (circuitId == 6) output = a && b ? 1 : 0;
        else if (circuitId == 10) output = a || b ? 1 : 0;
        else revert("unknown circuit");
        return abi.encodePacked(output);
    }
}
