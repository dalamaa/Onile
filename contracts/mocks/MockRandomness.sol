// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MockRandomness {
    bytes32 public seed;
    bool public ready = true;

    constructor(bytes32 initialSeed) {
        seed = initialSeed;
    }

    function setSeed(bytes32 nextSeed) external {
        seed = nextSeed;
    }

    function setReady(bool nextReady) external {
        ready = nextReady;
    }

    function randomness(uint256, uint256) external view returns (bytes32, bool) {
        return (seed, ready);
    }
}
