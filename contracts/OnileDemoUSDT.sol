// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Faucetable test token for the Onile hackathon demo.
/// @dev This is deliberately not USDT and has no monetary value.
contract OnileDemoUSDT {
    string public constant name = "Onile Demo Dollar";
    string public constant symbol = "otUSDT";
    uint8 public constant decimals = 6;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    uint256 public constant FAUCET_AMOUNT = 100 ether / 1e12; // 100 tokens at six decimals

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Faucet(address indexed recipient, uint256 amount);

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 permitted = allowance[from][msg.sender];
        require(permitted >= amount, "OnileToken: allowance");
        unchecked {
            allowance[from][msg.sender] = permitted - amount;
        }
        _transfer(from, to, amount);
        return true;
    }

    /// @notice Permissionless test-token faucet. There is no production value.
    function faucet() external returns (uint256 amount) {
        amount = FAUCET_AMOUNT;
        balanceOf[msg.sender] += amount;
        totalSupply += amount;
        emit Transfer(address(0), msg.sender, amount);
        emit Faucet(msg.sender, amount);
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(to != address(0), "OnileToken: zero recipient");
        uint256 fromBalance = balanceOf[from];
        require(fromBalance >= amount, "OnileToken: balance");
        unchecked {
            balanceOf[from] = fromBalance - amount;
            balanceOf[to] += amount;
        }
        emit Transfer(from, to, amount);
    }
}
