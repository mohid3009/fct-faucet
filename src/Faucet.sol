// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract Faucet {
    using SafeERC20 for IERC20;

    IERC20 public immutable token;
    uint256 public constant AMOUNT = 100e18;
    uint256 public constant COOLDOWN = 1 days;
    uint256 public constant DAILY_CAP = 300e18;
    mapping(address => uint256) public lastClaim;
    uint256 public windowStart;
    uint256 public claimedInWindow;

    error TooSoon(uint256 availableAt);
    error FaucetEmpty();
    error DailyCapReached();

    constructor(IERC20 _token) { token = _token; }

    function claim() external {
        uint256 last = lastClaim[msg.sender];
        if (last != 0 && block.timestamp < last + COOLDOWN) revert TooSoon(last + COOLDOWN);
        if (token.balanceOf(address(this)) < AMOUNT) revert FaucetEmpty();
        if (block.timestamp >= windowStart + 1 days) { windowStart = block.timestamp; claimedInWindow = 0; }
        if (claimedInWindow + AMOUNT > DAILY_CAP) revert DailyCapReached();
        claimedInWindow += AMOUNT;
        lastClaim[msg.sender] = block.timestamp;   // effects before interaction
        token.safeTransfer(msg.sender, AMOUNT);
    }
}
