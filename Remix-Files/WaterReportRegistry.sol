// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";

interface IWaterToken {
    function mint(address to, uint256 amount) external;
}

contract WaterReportRegistry is Ownable {
    struct Report {
        uint256 id;
        bytes32 root;
        string cid;
        uint64 startTs;
        uint64 endTs;
        uint256 blockNo;
        uint256 confirmations;
    }

    IWaterToken public token;
    uint256 public latestReportId;
    uint256 public rewardAmount;         // e.g., 10e18
    uint256 public maxRewardsPerReport;  // e.g., 50

    mapping(uint256 => Report) public reports;
    mapping(uint256 => mapping(address => bool)) public claimed;

    event ReportSubmitted(uint256 indexed id, bytes32 root, string cid, uint64 startTs, uint64 endTs);
    event ReportConfirmed(uint256 indexed id, address indexed user, uint256 reward);

    constructor(address initialOwner, address tokenAddress, uint256 _rewardAmount, uint256 _maxRewards)
        Ownable(initialOwner)
    {
        token = IWaterToken(tokenAddress);
        rewardAmount = _rewardAmount;
        maxRewardsPerReport = _maxRewards;
    }

    function submitReport(bytes32 root, string calldata cid, uint64 startTs, uint64 endTs) external onlyOwner {
        latestReportId += 1;
        reports[latestReportId] = Report({
            id: latestReportId,
            root: root,
            cid: cid,
            startTs: startTs,
            endTs: endTs,
            blockNo: block.number,
            confirmations: 0
        });
        emit ReportSubmitted(latestReportId, root, cid, startTs, endTs);
    }

    function confirmReport(uint256 reportId) external {
        Report storage r = reports[reportId];
        require(r.id != 0, "report not found");
        require(!claimed[reportId][msg.sender], "already claimed");
        require(r.confirmations < maxRewardsPerReport, "reward cap reached");

        claimed[reportId][msg.sender] = true;
        r.confirmations += 1;

        token.mint(msg.sender, rewardAmount);
        emit ReportConfirmed(reportId, msg.sender, rewardAmount);
    }

    function latestReport() external view returns (Report memory) {
        return reports[latestReportId];
    }

    function setRewardAmount(uint256 amt) external onlyOwner { rewardAmount = amt; }
    function setMaxRewardsPerReport(uint256 n) external onlyOwner { maxRewardsPerReport = n; }
}
