// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function transfer(address to, uint256 amount) external returns (bool);

    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

interface ITapeOutProcessor {
    function eval(uint256 circuitId, bytes calldata inputs) external view returns (bytes memory outputs);
}

interface IRandomnessSource {
    function randomness(uint256 matchId, uint256 requestedBlock) external view returns (bytes32 seed, bool ready);
}
